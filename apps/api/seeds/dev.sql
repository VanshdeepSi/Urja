-- Development seed (dev only, never production): the URJA '26 sports, a full fest day of fixtures relative to now (live,
-- starting soon, later, finished, cancelled), score timelines, a seeded fan (dev@thapar.edu, "Aarav Mehta", 60 points,
-- #14 of 31) and 30 leaderboard fans. Re-runnable: D1 enforces foreign keys, so child rows go first. Also clears the users the API smoke suite (scripts/smoke.mjs) creates.

-- ---- clean the dev rows (children first) ----
UPDATE score_events SET by_user = NULL WHERE by_user = 'dev-user' OR by_user LIKE 'lb-%' OR by_user IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
UPDATE points_ledger SET by_user = NULL WHERE by_user = 'dev-user' OR by_user LIKE 'lb-%' OR by_user IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
UPDATE stamps SET by_user = NULL WHERE by_user = 'dev-user' OR by_user LIKE 'lb-%' OR by_user IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
DELETE FROM score_events WHERE fixture_id LIKE 'dev-%' OR fixture_id LIKE 'sample-%';
DELETE FROM predictions WHERE fixture_id LIKE 'dev-%' OR fixture_id LIKE 'sample-%' OR user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
DELETE FROM points_ledger WHERE ref LIKE 'dev-%' OR ref LIKE 'sample-%' OR user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
DELETE FROM stamps WHERE user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
DELETE FROM redemptions WHERE user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
UPDATE fixtures SET home_team_id = NULL, away_team_id = NULL WHERE id LIKE 'dev-%' OR id LIKE 'sample-%' OR home_team_id LIKE 'dev-t-%' OR away_team_id LIKE 'dev-t-%';
DELETE FROM teams WHERE id LIKE 'dev-t-%' OR registration_id IN (SELECT id FROM registrations WHERE user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu')));
DELETE FROM registrations WHERE user_id = 'dev-user' OR user_id LIKE 'lb-%' OR user_id IN (SELECT id FROM users WHERE (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu'));
DELETE FROM users WHERE id = 'dev-user' OR id LIKE 'lb-%' OR (email = 'dev@thapar.edu' OR email LIKE 'smoke-%@thapar.edu');

-- ---- sports ----
INSERT OR REPLACE INTO sports (id, name, kind, venue, blurb, sort) VALUES
  ('athletics', 'Athletics', 'individual', 'Athletics track', 'Track and field: sprints, relays, jumps and throws.', 1),
  ('cricket', 'Cricket', 'team', 'Cricket ground', 'Eleven a side on the 22 yards.', 2),
  ('basketball', 'Basketball', 'team', 'Basketball courts', 'Fast breaks and buzzer-beaters on the outdoor courts.', 3),
  ('football', 'Football', 'team', 'Football ground', 'Day matches and floodlit nights.', 4),
  ('volleyball', 'Volleyball', 'team', 'Volleyball courts', 'Six a side across the net.', 5),
  ('tennis', 'Tennis', 'both', 'Tennis courts', 'Singles and doubles.', 6),
  ('shooting', 'Shooting', 'individual', 'Shooting range', 'Focus, stillness and a steady hand.', 7),
  ('badminton', 'Badminton', 'both', 'Indoor hall', 'Singles and doubles under the hall lights.', 8),
  ('table-tennis', 'Table Tennis', 'both', 'Indoor hall', 'Spin, speed and nerve.', 9),
  ('kabaddi', 'Kabaddi', 'team', 'Indoor court', 'The raid and the tackle.', 10),
  ('chess', 'Chess', 'individual', 'Seminar hall', 'Quiet rooms, loud minds.', 11);

-- ---- fixtures (times relative to now) ----
INSERT INTO fixtures (id, sport_id, stage, home, away, venue, starts_at, status, home_score, away_score, stream_url, predictable, updated_at) VALUES
  ('sample-kabaddi', 'kabaddi', 'Group round', 'Raiders', 'Bulls', 'Indoor court', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 minutes'), 'live', 21, 18, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-fb-g4', 'football', 'Group round', 'Wolves', 'Panthers', 'Football ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-40 minutes'), 'live', 1, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-bb-q1', 'basketball', 'Quarterfinal', 'Hawks', 'Comets', 'Basketball courts', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-25 minutes'), 'live', 44, 41, 'https://example.com/stream', 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-cr-sf1', 'cricket', 'Semifinal', 'Strikers', 'Mavericks', 'Cricket ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+4 minutes'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('sample-hockey', 'football', 'Semifinal', 'Falcons', 'Titans', 'Main ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+2 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-tt-qf1', 'table-tennis', 'Quarterfinal', 'R. Gill', 'A. Sharma', 'Indoor hall', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+3 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('sample-relay', 'athletics', '4 × 100 m relay', NULL, NULL, 'Athletics track', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+4 hours'), 'scheduled', 0, 0, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-bb-sf1', 'basketball', 'Semifinal', 'Hawks', 'Titans', 'Basketball courts', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+5 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-sh-f', 'shooting', '10 m air rifle final', NULL, NULL, 'Shooting range', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+6 hours'), 'scheduled', 0, 0, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('sample-chess', 'chess', 'Round 2', NULL, NULL, 'Seminar hall', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+20 hours'), 'scheduled', 0, 0, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-vb-sf1', 'volleyball', 'Semifinal', 'Spikers', 'Blockers', 'Volleyball courts', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+26 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-kb-sf1', 'kabaddi', 'Semifinal', 'Bulls', 'Panthers', 'Indoor court', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+28 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-fb-f', 'football', 'Final', 'Falcons', 'Wolves', 'Football ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+50 hours'), 'scheduled', 0, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-bd-f1', 'badminton', 'Final', 'Smashers', 'Shuttlers', 'Indoor hall', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 hours'), 'final', 2, 0, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-vb-g2', 'volleyball', 'Group round', 'Aces', 'Spikers', 'Volleyball courts', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-5 hours'), 'cancelled', 0, 0, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-cr-g1', 'cricket', 'Group round', 'Strikers', 'Royals', 'Cricket ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-26 hours'), 'final', 168, 142, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-fb-g1', 'football', 'Group round', 'Falcons', 'Wolves', 'Football ground', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-28 hours'), 'final', 2, 1, NULL, 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-bb-g1', 'basketball', 'Group round', 'Comets', 'Titans', 'Basketball courts', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 hours'), 'final', 58, 60, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds')),
  ('dev-ath-100', 'athletics', '100 m final', NULL, NULL, 'Athletics track', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-27 hours'), 'final', 0, 0, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+0 seconds'))
ON CONFLICT(id) DO UPDATE SET sport_id = excluded.sport_id, stage = excluded.stage, home = excluded.home, away = excluded.away, venue = excluded.venue,
  starts_at = excluded.starts_at, status = excluded.status, home_score = excluded.home_score, away_score = excluded.away_score,
  stream_url = excluded.stream_url, predictable = excluded.predictable, updated_at = excluded.updated_at;

-- ---- score timelines (per-side deltas add up to each score) ----
-- Each event is stamped minutes after its own fixture's kick-off, so a final's timeline sits on the day it was played
-- and a live match's latest event is a minute or two old.
INSERT INTO score_events (id, fixture_id, side, delta, label, at)
SELECT v.column1, v.column2, v.column3, v.column4, v.column5, strftime('%Y-%m-%dT%H:%M:%fZ', f.starts_at, '+' || v.column6 || ' minutes')
FROM (VALUES
  (1001, 'sample-kabaddi', 'home', 15, 'First half', 16),
  (1002, 'sample-kabaddi', 'away', 14, 'First half', 16),
  (1003, 'sample-kabaddi', 'home', 2, 'Raid point', 20),
  (1004, 'sample-kabaddi', 'away', 1, 'Tackle point', 22),
  (1005, 'sample-kabaddi', 'home', 3, 'Super raid', 24),
  (1006, 'sample-kabaddi', 'away', 2, 'Raid points', 26),
  (1007, 'sample-kabaddi', 'home', 1, 'Raid point', 27),
  (1008, 'sample-kabaddi', 'away', 1, 'Bonus point', 29),
  (1009, 'dev-fb-g4', 'home', 1, 'Goal', 18),
  (1010, 'dev-bb-q1', 'home', 22, 'End of Q1', 9),
  (1011, 'dev-bb-q1', 'away', 20, 'End of Q1', 9),
  (1012, 'dev-bb-q1', 'home', 13, 'End of Q2', 16),
  (1013, 'dev-bb-q1', 'away', 16, 'End of Q2', 16),
  (1014, 'dev-bb-q1', 'home', 3, 'Three-pointer', 18),
  (1015, 'dev-bb-q1', 'away', 2, 'Basket', 19),
  (1016, 'dev-bb-q1', 'home', 2, 'Basket', 20),
  (1017, 'dev-bb-q1', 'away', 3, 'Three-pointer', 21),
  (1018, 'dev-bb-q1', 'home', 2, 'Basket', 22),
  (1019, 'dev-bb-q1', 'home', 2, 'Basket', 23),
  (1020, 'dev-bd-f1', 'home', 1, 'First game', 10),
  (1021, 'dev-bd-f1', 'home', 1, 'Second game', 30),
  (1022, 'dev-bd-f1', NULL, 0, 'Match won', 31),
  (1023, 'dev-cr-g1', 'home', 52, 'Powerplay', 20),
  (1024, 'dev-cr-g1', 'home', 79, 'Overs 7 to 15', 50),
  (1025, 'dev-cr-g1', 'home', 37, 'Final overs', 70),
  (1026, 'dev-cr-g1', 'away', 38, 'Powerplay', 100),
  (1027, 'dev-cr-g1', 'away', 71, 'Overs 7 to 15', 130),
  (1028, 'dev-cr-g1', 'away', 33, 'Final overs', 150),
  (1029, 'dev-fb-g1', 'home', 1, 'Goal', 25),
  (1030, 'dev-fb-g1', 'away', 1, 'Goal', 50),
  (1031, 'dev-fb-g1', 'home', 1, 'Goal', 80),
  (1032, 'dev-fb-g1', NULL, 0, 'Full time', 90),
  (1033, 'dev-bb-g1', 'home', 29, 'First half', 25),
  (1034, 'dev-bb-g1', 'away', 27, 'First half', 25),
  (1035, 'dev-bb-g1', 'home', 29, 'Second half', 55),
  (1036, 'dev-bb-g1', 'away', 33, 'Second half', 55),
  (1037, 'dev-ath-100', NULL, 0, 'Heats complete', 0),
  (1038, 'dev-ath-100', NULL, 0, 'Final run', 10),
  (1039, 'dev-ath-100', NULL, 0, 'Results confirmed', 20)
) AS v JOIN fixtures f ON f.id = v.column2;

-- ---- the seeded fan and 30 leaderboard fans ----
INSERT INTO users (id, google_sub, email, name, avatar_url, college, is_thapar, role, pass_secret) VALUES
  ('dev-user', 'dev:dev@thapar.edu', 'dev@thapar.edu', 'Aarav Mehta', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'dev-pass-secret'),
  ('lb-01', 'seed:lb-01', 'ishaan.kapoor@example.com', 'Ishaan Kapoor', NULL, 'Punjabi University, Patiala', 0, 'fan', 'seed-lb-01'),
  ('lb-02', 'seed:lb-02', 'meher.sandhu@example.com', 'Meher Sandhu', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-02'),
  ('lb-03', 'seed:lb-03', 'kabir.arora@example.com', 'Kabir Arora', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-03'),
  ('lb-04', 'seed:lb-04', 'ananya.bedi@example.com', 'Ananya Bedi', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-04'),
  ('lb-05', 'seed:lb-05', 'arjun.grewal@example.com', 'Arjun Grewal', NULL, 'Chitkara University', 0, 'fan', 'seed-lb-05'),
  ('lb-06', 'seed:lb-06', 'simran.kaur@example.com', 'Simran Kaur', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-06'),
  ('lb-07', 'seed:lb-07', 'vihaan.malhotra@example.com', 'Vihaan Malhotra', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-07'),
  ('lb-08', 'seed:lb-08', 'tara.sethi@example.com', 'Tara Sethi', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-08'),
  ('lb-09', 'seed:lb-09', 'reyansh.gill@example.com', 'Reyansh Gill', NULL, NULL, 0, 'fan', 'seed-lb-09'),
  ('lb-10', 'seed:lb-10', 'naina.chawla@example.com', 'Naina Chawla', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-10'),
  ('lb-11', 'seed:lb-11', 'dhruv.bansal@example.com', 'Dhruv Bansal', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-11'),
  ('lb-12', 'seed:lb-12', 'aditi.rana@example.com', 'Aditi Rana', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-12'),
  ('lb-13', 'seed:lb-13', 'kunal.sood@example.com', 'Kunal Sood', NULL, 'Punjabi University, Patiala', 0, 'fan', 'seed-lb-13'),
  ('lb-14', 'seed:lb-14', 'riya.mahajan@example.com', 'Riya Mahajan', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-14'),
  ('lb-15', 'seed:lb-15', 'yash.dhillon@example.com', 'Yash Dhillon', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-15'),
  ('lb-16', 'seed:lb-16', 'saanvi.goyal@example.com', 'Saanvi Goyal', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-16'),
  ('lb-17', 'seed:lb-17', 'aryan.thakur@example.com', 'Aryan Thakur', NULL, 'Chitkara University', 0, 'fan', 'seed-lb-17'),
  ('lb-18', 'seed:lb-18', 'pihu.batra@example.com', 'Pihu Batra', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-18'),
  ('lb-19', 'seed:lb-19', 'rohan.walia@example.com', 'Rohan Walia', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-19'),
  ('lb-20', 'seed:lb-20', 'kavya.anand@example.com', 'Kavya Anand', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-20'),
  ('lb-21', 'seed:lb-21', 'neel.bhatia@example.com', 'Neel Bhatia', NULL, NULL, 0, 'fan', 'seed-lb-21'),
  ('lb-22', 'seed:lb-22', 'ira.saini@example.com', 'Ira Saini', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-22'),
  ('lb-23', 'seed:lb-23', 'veer.sidhu@example.com', 'Veer Sidhu', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-23'),
  ('lb-24', 'seed:lb-24', 'myra.khanna@example.com', 'Myra Khanna', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-24'),
  ('lb-25', 'seed:lb-25', 'aarush.jindal@example.com', 'Aarush Jindal', NULL, 'Punjabi University, Patiala', 0, 'fan', 'seed-lb-25'),
  ('lb-26', 'seed:lb-26', 'zoya.mittal@example.com', 'Zoya Mittal', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-26'),
  ('lb-27', 'seed:lb-27', 'parth.ahuja@example.com', 'Parth Ahuja', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-27'),
  ('lb-28', 'seed:lb-28', 'diya.verma@example.com', 'Diya Verma', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-28'),
  ('lb-29', 'seed:lb-29', 'karan.brar@example.com', 'Karan Brar', NULL, 'Chitkara University', 0, 'fan', 'seed-lb-29'),
  ('lb-30', 'seed:lb-30', 'nysa.oberoi@example.com', 'Nysa Oberoi', NULL, 'Thapar Institute of Engineering & Technology', 1, 'fan', 'seed-lb-30');

INSERT INTO points_ledger (user_id, delta, reason, ref, at) VALUES
  ('lb-01', 410, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 hours')),
  ('lb-02', 365, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-37 hours')),
  ('lb-03', 320, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-44 hours')),
  ('lb-04', 280, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-51 hours')),
  ('lb-05', 245, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-58 hours')),
  ('lb-06', 210, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-65 hours')),
  ('lb-07', 180, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-72 hours')),
  ('lb-08', 150, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-79 hours')),
  ('lb-09', 125, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-86 hours')),
  ('lb-10', 105, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-93 hours')),
  ('lb-11', 90, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-100 hours')),
  ('lb-12', 80, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-107 hours')),
  ('lb-13', 70, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-114 hours')),
  ('lb-14', 55, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-121 hours')),
  ('lb-15', 50, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-128 hours')),
  ('lb-16', 45, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-135 hours')),
  ('lb-17', 40, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-142 hours')),
  ('lb-18', 35, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-149 hours')),
  ('lb-19', 30, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-156 hours')),
  ('lb-20', 28, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-163 hours')),
  ('lb-21', 25, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-170 hours')),
  ('lb-22', 22, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-177 hours')),
  ('lb-23', 20, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-184 hours')),
  ('lb-24', 18, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-191 hours')),
  ('lb-25', 15, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-198 hours')),
  ('lb-26', 12, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-205 hours')),
  ('lb-27', 10, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-212 hours')),
  ('lb-28', 8, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-219 hours')),
  ('lb-29', 6, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-226 hours')),
  ('lb-30', 5, 'adjustment', 'seed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-233 hours'));

-- ---- the seeded fan: 60 points (#14 of 31), two stamps, three registrations, five picks ----
INSERT INTO predictions (user_id, fixture_id, winner, margin, locked_at, scored, updated_at) VALUES
  ('dev-user', 'dev-cr-g1', 'home', '4+', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1405 minutes'), 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1600 minutes')),
  ('dev-user', 'dev-fb-g1', 'away', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1585 minutes'), 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1700 minutes')),
  ('dev-user', 'dev-bd-f1', 'home', '2', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-120 minutes'), 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-200 minutes')),
  ('dev-user', 'dev-fb-g4', 'home', '1', NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-60 minutes')),
  ('dev-user', 'sample-hockey', 'home', NULL, NULL, 0, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 minutes'));

INSERT INTO points_ledger (user_id, delta, reason, ref, by_user, at) VALUES
  ('dev-user', 5, 'checkin', 'stamp:aadi', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1800 minutes')),
  ('dev-user', 10, 'winner', 'dev-cr-g1', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1405 minutes')),
  ('dev-user', 15, 'margin', 'dev-cr-g1', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1405 minutes')),
  ('dev-user', 5, 'checkin', 'stamp:udaan', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-360 minutes')),
  ('dev-user', 10, 'winner', 'dev-bd-f1', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-120 minutes')),
  ('dev-user', 15, 'margin', 'dev-bd-f1', NULL, strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-120 minutes'));

INSERT INTO stamps (user_id, era, at) VALUES
  ('dev-user', 'aadi', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1800 minutes')),
  ('dev-user', 'udaan', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-360 minutes'));

INSERT INTO registrations (id, user_id, sport_id, team_name, members, status, created_at) VALUES
  ('dev-reg-cricket', 'dev-user', 'cricket', 'Hostel J XI', '[{"name":"Aarav Mehta","email":"dev@thapar.edu"},{"name":"Kabir Arora"},{"name":"Reyansh Gill"}]', 'confirmed', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-6 days')),
  ('dev-reg-badminton', 'dev-user', 'badminton', NULL, '[]', 'interested', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-3 days')),
  ('dev-reg-chess', 'dev-user', 'chess', NULL, '[]', 'pending_payment', strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-2 days'));

-- ---- the merch shop (sample items until the organisers set the real list) ----
INSERT OR REPLACE INTO goodies (id, name, cost, needs_stamps, stock, blurb, icon, sort, sample, active) VALUES
  ('wristband', 'URJA wristband', 0, 4, 500, 'Fill all four stamps on your pass and it is yours.', 'wristband', 1, 0, 1),
  ('stickers', 'Sticker pack', 30, 0, 400, 'The four eras and the URJA arrow, for your laptop.', 'stickers', 2, 1, 1),
  ('cap', 'URJA cap', 120, 0, 150, 'Embroidered arrow, one size.', 'cap', 3, 1, 1),
  ('bottle', 'Steel bottle', 150, 0, 100, 'Keeps the water cold through a long afternoon.', 'bottle', 4, 1, 1),
  ('tee', 'URJA 2027 tee', 250, 0, 120, 'The four-era print on the back.', 'tee', 5, 1, 1),
  ('tote', 'Canvas tote', 90, 0, 0, 'Back soon.', 'tote', 6, 1, 1);

-- ---- college teams (sample colleges, local development only) and the fixtures they play ----
INSERT INTO teams (id, sport_id, name, college, registration_id) VALUES
  ('dev-t-kb-thapar', 'kabaddi', 'Thapar', 'Thapar Institute of Engineering & Technology', NULL),
  ('dev-t-kb-pec', 'kabaddi', 'PEC', 'Punjab Engineering College, Chandigarh', NULL),
  ('dev-t-kb-pu', 'kabaddi', 'Punjabi University', 'Punjabi University, Patiala', NULL),
  ('dev-t-fb-thapar', 'football', 'Thapar', 'Thapar Institute of Engineering & Technology', NULL),
  ('dev-t-fb-pec', 'football', 'PEC', 'Punjab Engineering College, Chandigarh', NULL),
  ('dev-t-fb-cu', 'football', 'Chitkara', 'Chitkara University', NULL),
  ('dev-t-fb-pu', 'football', 'Punjabi University', 'Punjabi University, Patiala', NULL),
  ('dev-t-bb-thapar', 'basketball', 'Thapar', 'Thapar Institute of Engineering & Technology', NULL),
  ('dev-t-bb-iitr', 'basketball', 'IIT Ropar', 'IIT Ropar', NULL),
  ('dev-t-bb-cu', 'basketball', 'Chitkara', 'Chitkara University', NULL),
  ('dev-t-cr-thapar', 'cricket', 'Hostel J XI', 'Thapar Institute of Engineering & Technology', 'dev-reg-cricket'),
  ('dev-t-cr-pec', 'cricket', 'PEC', 'Punjab Engineering College, Chandigarh', NULL),
  ('dev-t-cr-pu', 'cricket', 'Punjabi University', 'Punjabi University, Patiala', NULL),
  ('dev-t-vb-thapar', 'volleyball', 'Thapar', 'Thapar Institute of Engineering & Technology', NULL),
  ('dev-t-vb-cu', 'volleyball', 'Chitkara', 'Chitkara University', NULL),
  ('dev-t-vb-iitr', 'volleyball', 'IIT Ropar', 'IIT Ropar', NULL),
  ('dev-t-bd-thapar', 'badminton', 'Thapar', 'Thapar Institute of Engineering & Technology', NULL),
  ('dev-t-bd-pec', 'badminton', 'PEC', 'Punjab Engineering College, Chandigarh', NULL);
UPDATE registrations SET college = 'Thapar Institute of Engineering & Technology' WHERE id = 'dev-reg-cricket';

UPDATE fixtures SET home_team_id = v.column2, away_team_id = v.column3,
  home = (SELECT name FROM teams WHERE id = v.column2), away = (SELECT name FROM teams WHERE id = v.column3)
FROM (VALUES
  ('sample-kabaddi', 'dev-t-kb-thapar', 'dev-t-kb-pec'),
  ('dev-fb-g4', 'dev-t-fb-cu', 'dev-t-fb-pu'),
  ('dev-bb-q1', 'dev-t-bb-iitr', 'dev-t-bb-thapar'),
  ('dev-cr-sf1', 'dev-t-cr-thapar', 'dev-t-cr-pu'),
  ('sample-hockey', 'dev-t-fb-pec', 'dev-t-fb-thapar'),
  ('dev-bb-sf1', 'dev-t-bb-iitr', 'dev-t-bb-cu'),
  ('dev-vb-sf1', 'dev-t-vb-thapar', 'dev-t-vb-cu'),
  ('dev-kb-sf1', 'dev-t-kb-pec', 'dev-t-kb-pu'),
  ('dev-fb-f', 'dev-t-fb-pec', 'dev-t-fb-cu'),
  ('dev-bd-f1', 'dev-t-bd-thapar', 'dev-t-bd-pec'),
  ('dev-vb-g2', 'dev-t-vb-iitr', 'dev-t-vb-thapar'),
  ('dev-cr-g1', 'dev-t-cr-thapar', 'dev-t-cr-pec'),
  ('dev-fb-g1', 'dev-t-fb-pec', 'dev-t-fb-cu'),
  ('dev-bb-g1', 'dev-t-bb-cu', 'dev-t-bb-thapar')
) AS v WHERE fixtures.id = v.column1;
