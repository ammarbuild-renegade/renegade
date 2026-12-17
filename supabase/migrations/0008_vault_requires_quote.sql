-- Every vault item must carry the words it came from.
--
-- Section 10 of the Phase 4 guide lists this as an acceptance criterion:
-- "Every vault item has a verbatim quote - verified by query, not by reading
-- code". It was true of one of the two writers. Extraction enforces it through
-- the three filters in 4.3 and records which transcript the quote came from;
-- the operator's own form accepted `quote` as null, and the Phase 3 action
-- behind it validated it as nullable.
--
-- That is the product's central claim with a hole in it. Every post is
-- supposed to be traceable to something the client actually said, and
-- post_sources points at pov_items - so a vault item with no quote makes a
-- post that cites an assertion nobody can source. The vault component's own
-- comment has said so since Phase 3: "An item with no quote is an assertion
-- nobody can source."
--
-- Enforced here rather than only in the action because there are two writers
-- and there will be more - the retry path, and whatever Phase 5 adds. A rule
-- that lives in one caller is a rule the next caller does not know about.
--
-- Safe to apply: pov_items currently holds no rows whose quote is null. If a
-- future environment does, this fails loudly at migration time rather than
-- leaving the claim quietly broken, which is the correct outcome.

alter table pov_items
  alter column quote set not null;

-- Not null is not enough on a text column: '' and '   ' are both non-null and
-- neither is a quote.
alter table pov_items
  add constraint pov_items_quote_not_blank
  check (length(btrim(quote)) > 0);

comment on column pov_items.quote is
  'The client''s own words, verbatim from the source. Required: an item without one cannot be traced, and neither can a post built from it.';
