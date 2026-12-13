-- Invite links: each player can have one secret code. Anyone signed in who opens
-- /friend/<code> can become their friend in one tap. NULL until the player first asks for a link;
-- making a new link replaces the code, so old links stop working.
ALTER TABLE players ADD COLUMN invite_code TEXT;
CREATE UNIQUE INDEX players_invite_code ON players (invite_code);
