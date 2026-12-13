# 0005: Friends list and challenges

Date: 2026-12-13

- Friends are for signed-in players only (Yash, 12 Dec); guests keep share links.
- Storage is a free Cloudflare D1 database `rook-and-roll` (Yash gave the go-ahead on 13 Dec).
  Plain SQL with `?` placeholders and wrangler migrations instead of Drizzle: four tables don't
  need an ORM, and it is one dependency less. The architecture doc's Drizzle can still come later.
- Every signed-in player gets a username made from their name, changeable, so friends can always
  be added by username and account ids never leave the server.
- A declined friend request is not reported to the sender and can't be re-sent for a week.
- A challenge creates the game at once with the friend's seat kept for their account (`invited` in
  the game record), lasts 10 minutes, and calls the game off when declined or cancelled.
- New things show up by refreshing every 45 s while the site is visible, not by push, to stay
  simple and inside the free plans (see docs/friends.md for the numbers).
- Signed-in players get their seat back by account on any device, not only by seat token.
- Invite links (Yash, 13 Dec): one secret code per player, made on first use and replaceable.
  Opening it and tapping Add friend makes friends straight away, with no request to accept,
  because sharing the link is the owner's consent (migration 0002).
