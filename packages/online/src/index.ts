/**
 * @rook-and-roll/online
 *
 * - The WebSocket protocol between the browser and the game server (protocol.ts).
 * - `Room`: the rules of one online game, with no network or storage (room.ts).
 * - The friends API shapes and the username rule (friends.ts).
 */
export * from './protocol';
export * from './room';
export * from './friends';
