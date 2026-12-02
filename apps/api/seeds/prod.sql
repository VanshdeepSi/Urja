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


-- The merch shop. Everything but the wristband is a SAMPLE (sample = 1, labelled "Sample" in the app) until the
-- organisers set the real items, point costs and stock (UPDATE goodies …, or set sample = 0 on a confirmed item).
INSERT OR REPLACE INTO goodies (id, name, cost, needs_stamps, stock, blurb, icon, sort, sample, active) VALUES
  ('wristband', 'URJA wristband', 0, 4, 500, 'Fill all four stamps on your pass and it is yours.', 'wristband', 1, 0, 1),
  ('stickers', 'Sticker pack', 30, 0, 400, 'The four eras and the URJA arrow, for your laptop.', 'stickers', 2, 1, 1),
  ('cap', 'URJA cap', 120, 0, 150, 'Embroidered arrow, one size.', 'cap', 3, 1, 1),
  ('bottle', 'Steel bottle', 150, 0, 100, 'Keeps the water cold through a long afternoon.', 'bottle', 4, 1, 1),
  ('tee', 'URJA 2027 tee', 250, 0, 120, 'The four-era print on the back.', 'tee', 5, 1, 1);
