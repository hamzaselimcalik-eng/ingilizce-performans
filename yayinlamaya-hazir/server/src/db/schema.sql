CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text, email text, password_hash text,
  display_name text NOT NULL,
  avatar jsonb NOT NULL,
  is_guest boolean NOT NULL DEFAULT false,
  xp integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_idx ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_idx ON users (lower(email));

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS media (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid REFERENCES users(id) ON DELETE SET NULL,
  mime text NOT NULL,
  bytes bytea NOT NULL,
  size integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quizzes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  category text NOT NULL DEFAULT 'Diğer',
  theme smallint NOT NULL DEFAULT 0,
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','unlisted','public')),
  allow_copy boolean NOT NULL DEFAULT false,
  plays integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS quizzes_owner_idx ON quizzes(owner_id);
CREATE INDEX IF NOT EXISTS quizzes_public_idx ON quizzes(visibility, plays DESC);

CREATE TABLE IF NOT EXISTS questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
  position integer NOT NULL,
  text text NOT NULL,
  options jsonb NOT NULL,
  time_limit integer NOT NULL,
  points integer NOT NULL,
  image_id uuid REFERENCES media(id) ON DELETE SET NULL,
  video_url text,
  explanation text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS questions_quiz_idx ON questions(quiz_id, position);

CREATE TABLE IF NOT EXISTS favorites (
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  quiz_id uuid REFERENCES quizzes(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, quiz_id)
);

CREATE TABLE IF NOT EXISTS games (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quiz_id uuid REFERENCES quizzes(id) ON DELETE SET NULL,
  quiz_title text NOT NULL,
  mode text NOT NULL,
  player_count integer NOT NULL,
  total_questions integer NOT NULL,
  started_at timestamptz NOT NULL,
  finished_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS game_players (
  game_id uuid REFERENCES games(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  score integer NOT NULL, rank integer NOT NULL,
  correct integer NOT NULL, answered integer NOT NULL,
  best_streak integer NOT NULL, avg_ms integer NOT NULL,
  won boolean NOT NULL, xp_gained integer NOT NULL,
  PRIMARY KEY (game_id, user_id)
);
CREATE INDEX IF NOT EXISTS game_players_user_idx ON game_players(user_id);

CREATE TABLE IF NOT EXISTS achievements (
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  key text NOT NULL,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, key)
);
