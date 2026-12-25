-- Objects the initial schema depends on. Sorts before 0000_orange_chamber.sql.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Normalises part names (case, punctuation, interchangeable Amharic letters).
CREATE OR REPLACE FUNCTION fold_text(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $f$
  SELECT btrim(
    regexp_replace(
      regexp_replace(
        translate(lower(coalesce(t,'')),
          'ሐሑሒሓሔሕሖሗኀኁኂኃኄኅኆኇሠሡሢሣሤሥሦሧዐዑዒዓዔዕዖፀፁፂፃፄፅፆፇ',
          'ሀሁሂሃሄህሆሇሀሁሂሃሄህሆሇሰሱሲሳሴስሶሷአኡኢኣኤእኦጸጹጺጻጼጽጾጿ'),
        '[/\\_.,()%:;።፣፤፡-]+', ' ', 'g'),
      '\s+', ' ', 'g'))
$f$;
