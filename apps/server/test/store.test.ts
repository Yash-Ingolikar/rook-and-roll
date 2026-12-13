/**
 * The friends store against a real SQLite database (Node's built-in one), with the same tables
 * as production (migrations/*.sql).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { FriendsStore } from '../src/friends/store';
import type { Sql, SqlValue } from '../src/friends/sql';

const MIGRATIONS = new URL('../../../migrations/', import.meta.url);

function testSql(): Sql {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  for (const f of readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(f, MIGRATIONS), 'utf8'));
  const p = (q: string) => db.prepare(q);
  return {
    all: async <T>(q: string, ...v: SqlValue[]) => p(q).all(...v) as T[],
    first: async <T>(q: string, ...v: SqlValue[]) => (p(q).get(...v) as T | undefined) ?? null,
    run: async (q: string, ...v: SqlValue[]) => Number(p(q).run(...v).changes),
    batch: async (list) => {
      db.exec('BEGIN');
      try {
        const out = list.map((s) => (/^\s*select/i.test(s.query) ? p(s.query).all(...s.params) : (p(s.query).run(...s.params), [])));
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
  };
}

const T = 1_700_000_000_000;
const ana = { uid: 'uid-ana', name: 'Ana López' };
const ben = { uid: 'uid-ben', name: 'Ben' };
const cy = { uid: 'uid-cy', name: 'Cy' };

let store: FriendsStore;
beforeEach(async () => {
  store = new FriendsStore(testSql());
  for (const p of [ana, ben, cy]) await store.visit(p, T);
});

describe('players and usernames', () => {
  it('gives every new player a username from their name', async () => {
    expect((await store.overview(ana.uid, T)).me).toEqual({ username: 'ana_lopez', name: 'Ana López' });
    expect((await store.overview(ben.uid, T)).me.username).toBe('ben');
    // A second Ben gets digits added.
    await store.visit({ uid: 'uid-ben2', name: 'Ben' }, T);
    expect((await store.overview('uid-ben2', T)).me.username).toMatch(/^ben_\d{4}$/);
  });

  it('lets players change their username, but not to a taken, reserved or bad one', async () => {
    expect(await store.setUsername(ana.uid, '@Ana')).toBe('ana');
    await expect(store.setUsername(ben.uid, 'ANA')).rejects.toThrow('taken');
    await expect(store.setUsername(ben.uid, 'admin')).rejects.toThrow('taken');
    await expect(store.setUsername(ben.uid, 'a b')).rejects.toThrow('3 to 20');
    await expect(store.setUsername(ben.uid, "x'; DROP TABLE players; --")).rejects.toThrow('3 to 20');
    expect((await store.findByUsername('Ana')).uid).toBe(ana.uid);
    await expect(store.findByUsername('nobody')).rejects.toThrow('No player');
  });
});

describe('friend requests', () => {
  it('becomes friends when the request is accepted', async () => {
    expect(await store.sendRequest(ana.uid, ben.uid, T)).toBe('sent');
    expect((await store.overview(ben.uid, T)).requests.incoming).toEqual([{ username: 'ana_lopez', name: 'Ana López', at: T }]);
    expect((await store.overview(ana.uid, T)).requests.outgoing.map((r) => r.username)).toEqual(['ben']);
    await store.answerRequest(ben.uid, ana.uid, true, T + 1);
    const a = await store.overview(ana.uid, T + 2);
    expect(a.friends).toEqual([{ username: 'ben', name: 'Ben', online: true, since: T + 1 }]);
    expect(a.requests.outgoing).toEqual([]);
    expect((await store.overview(ben.uid, T + 2)).friends.map((f) => f.username)).toEqual(['ana_lopez']);
    expect(await store.sendRequest(ana.uid, ben.uid, T)).toBe('already-friends');
  });

  it('makes friends at once when both asked each other', async () => {
    await store.sendRequest(ana.uid, ben.uid, T);
    expect(await store.sendRequest(ben.uid, ana.uid, T)).toBe('friends');
    expect(await store.areFriends(ana.uid, ben.uid)).toBe(true);
  });

  it('keeps a declined request quiet for a week', async () => {
    await store.sendRequest(ana.uid, ben.uid, T);
    await store.answerRequest(ben.uid, ana.uid, false, T);
    expect((await store.overview(ben.uid, T)).requests.incoming).toEqual([]);
    // Ana is not told, and sending again doesn't reach Ben.
    expect(await store.sendRequest(ana.uid, ben.uid, T + 1000)).toBe('sent');
    expect((await store.overview(ben.uid, T + 1000)).requests.incoming).toEqual([]);
    // After a week it can be sent again.
    const later = T + 8 * 24 * 3600 * 1000;
    expect(await store.sendRequest(ana.uid, ben.uid, later)).toBe('sent');
    expect((await store.overview(ben.uid, later)).requests.incoming).toHaveLength(1);
  });

  it('refuses requests to yourself and answers to requests that do not exist', async () => {
    await expect(store.sendRequest(ana.uid, ana.uid, T)).rejects.toThrow("That's you");
    await expect(store.answerRequest(ben.uid, cy.uid, true, T)).rejects.toThrow('no longer');
  });

  it('cancels and unfriends', async () => {
    await store.sendRequest(ana.uid, cy.uid, T);
    await store.cancelRequest(ana.uid, cy.uid);
    expect((await store.overview(cy.uid, T)).requests.incoming).toEqual([]);
    await store.sendRequest(ana.uid, ben.uid, T);
    await store.answerRequest(ben.uid, ana.uid, true, T);
    await store.removeFriend(ben.uid, ana.uid);
    expect(await store.areFriends(ana.uid, ben.uid)).toBe(false);
    expect((await store.overview(ana.uid, T)).friends).toEqual([]);
  });

  it('shows friends as online only if they visited lately', async () => {
    await store.sendRequest(ana.uid, ben.uid, T);
    await store.answerRequest(ben.uid, ana.uid, true, T);
    expect((await store.overview(ana.uid, T + 10 * 60_000)).friends[0].online).toBe(false);
  });
});

describe('challenges', () => {
  beforeEach(async () => {
    await store.sendRequest(ana.uid, ben.uid, T);
    await store.answerRequest(ben.uid, ana.uid, true, T);
  });

  const challenge = (id: string) => ({ id, to: ben.uid, variant: 'uno', timeControl: '3+2' as const, theirColor: 'b' as const });

  it('only lets friends challenge each other', async () => {
    await expect(store.checkCanChallenge(ana.uid, cy.uid, T)).rejects.toThrow('only challenge your friends');
    await expect(store.checkCanChallenge(ana.uid, ana.uid, T)).rejects.toThrow("can't challenge yourself");
    await store.checkCanChallenge(ana.uid, ben.uid, T);
  });

  it('shows a challenge to both players until it is answered or expires', async () => {
    await store.addChallenge(ana.uid, challenge('aaaaaaaaaa'), T);
    const incoming = (await store.overview(ben.uid, T)).challenges.incoming;
    expect(incoming).toMatchObject([{ id: 'aaaaaaaaaa', player: { username: 'ana_lopez' }, variant: 'uno', timeControl: '3+2', theirColor: 'b' }]);
    expect((await store.overview(ana.uid, T)).challenges.outgoing).toMatchObject([{ id: 'aaaaaaaaaa', player: { username: 'ben' }, status: 'pending' }]);
    expect((await store.overview(ben.uid, T + 11 * 60_000)).challenges.incoming).toEqual([]);
  });

  it('lets only the challenged player accept or decline, and only the challenger cancel', async () => {
    await store.addChallenge(ana.uid, challenge('aaaaaaaaaa'), T);
    await expect(store.answerChallenge(cy.uid, 'aaaaaaaaaa', 'accept', T)).rejects.toThrow('No such');
    await expect(store.answerChallenge(ana.uid, 'aaaaaaaaaa', 'accept', T)).rejects.toThrow('No such');
    await expect(store.answerChallenge(ben.uid, 'aaaaaaaaaa', 'cancel', T)).rejects.toThrow('No such');
    await store.answerChallenge(ben.uid, 'aaaaaaaaaa', 'decline', T);
    expect((await store.overview(ana.uid, T)).challenges.outgoing[0].status).toBe('declined');
    await expect(store.answerChallenge(ben.uid, 'aaaaaaaaaa', 'accept', T)).rejects.toThrow('no longer open');

    await store.addChallenge(ana.uid, challenge('bbbbbbbbbb'), T);
    await store.answerChallenge(ana.uid, 'bbbbbbbbbb', 'cancel', T);
    expect((await store.overview(ben.uid, T)).challenges.incoming).toEqual([]);
  });

  it('caps waiting challenges', async () => {
    for (let i = 0; i < 5; i++) await store.addChallenge(ana.uid, challenge(`cccccccc${i}${i}`), T);
    await expect(store.checkCanChallenge(ana.uid, ben.uid, T)).rejects.toThrow('5 challenges');
    // Expired ones are cleared out, making room again.
    await store.checkCanChallenge(ana.uid, ben.uid, T + 11 * 60_000);
  });

  it('drops pending challenges when friends part', async () => {
    await store.addChallenge(ana.uid, challenge('aaaaaaaaaa'), T);
    await store.removeFriend(ana.uid, ben.uid);
    expect((await store.overview(ben.uid, T)).challenges.incoming).toEqual([]);
  });
});
