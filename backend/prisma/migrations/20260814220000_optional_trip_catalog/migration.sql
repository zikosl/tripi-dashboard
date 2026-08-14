-- Trip locations now come directly from the bundled Wilaya/commune catalog.
-- Categories and legacy destination records remain available for old trips,
-- but new trips no longer require either relation.
ALTER TABLE "Trip" ALTER COLUMN "categoryId" DROP NOT NULL;
ALTER TABLE "Trip" ALTER COLUMN "destinationId" DROP NOT NULL;
