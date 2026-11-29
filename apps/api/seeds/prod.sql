-- Production seed: the sports and the goodie. Fixtures are created by organisers in the admin.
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


INSERT OR REPLACE INTO goodies (id, name, cost, needs_stamps, stock) VALUES
  ('wristband', 'URJA wristband', 0, 4, 500);
