import { randomUUID } from "node:crypto";
import { fixtureSlugs, testPool } from "./test-database";

export default async function globalSetup() {
  const cityId = randomUUID();
  const neighborhoodId = randomUUID();
  const categoryId = randomUUID();
  await testPool.query(
    `insert into "City" (id,name,"stateCode","countryCode",slug,timezone,active,"createdAt","updatedAt")
     values ($1,'Curitiba E2E','PR','BR',$2,'America/Sao_Paulo',true,now(),now())
     on conflict (slug) do update set name=excluded.name,"updatedAt"=now()`,
    [cityId, fixtureSlugs.city],
  );
  const city = await testPool.query<{ id: string }>(
    'select id from "City" where slug=$1',
    [fixtureSlugs.city],
  );
  await testPool.query(
    `insert into "Neighborhood" (id,"cityId",name,slug,active,"createdAt","updatedAt")
     values ($1,$2,'Centro E2E',$3,true,now(),now())
     on conflict ("cityId",slug) do update set name=excluded.name,"updatedAt"=now()`,
    [neighborhoodId, city.rows[0]!.id, fixtureSlugs.neighborhood],
  );
  await testPool.query(
    `insert into "Category" (id,name,slug,active,"createdAt","updatedAt")
     values ($1,'Bar E2E',$2,true,now(),now())
     on conflict (slug) do update set name=excluded.name,"updatedAt"=now()`,
    [categoryId, fixtureSlugs.category],
  );
  await testPool.query(
    `insert into "Tag" (id,name,slug,category,active,"createdAt","updatedAt")
     values ($1,'Música E2E',$2,'ambiente',true,now(),now())
     on conflict (slug) do update set name=excluded.name,active=true,"updatedAt"=now()`,
    [randomUUID(), fixtureSlugs.tag],
  );
  const [neighborhood, category] = await Promise.all([
    testPool.query<{ id: string }>(
      'select id from "Neighborhood" where "cityId"=$1 and slug=$2',
      [city.rows[0]!.id, fixtureSlugs.neighborhood],
    ),
    testPool.query<{ id: string }>('select id from "Category" where slug=$1', [
      fixtureSlugs.category,
    ]),
  ]);
  for (const [index, slug] of fixtureSlugs.venues.entries()) {
    await testPool.query(
      `insert into "Venue" (id,"cityId","neighborhoodId","categoryId",name,slug,"addressLine",status,"publishedAt","createdAt","updatedAt")
       values ($1,$2,$3,$4,$5,$6,$7,'PUBLISHED',now(),now(),now())
       on conflict (slug) do update set status='PUBLISHED',"publishedAt"=now(),"updatedAt"=now()`,
      [
        randomUUID(),
        city.rows[0]!.id,
        neighborhood.rows[0]!.id,
        category.rows[0]!.id,
        index === 0
          ? "E2E Venue Alpha"
          : index === 1
            ? "E2E Venue Beta"
            : "E2E Venue Gamma",
        slug,
        `Rua Fixture ${index + 1}`,
      ],
    );
  }
  const fixtureTag = await testPool.query<{ id: string }>(
    'select id from "Tag" where slug=$1',
    [fixtureSlugs.tag],
  );
  await testPool.query(
    `insert into "VenueTag" ("venueId","tagId",weight)
     select id,$1,80 from "Venue" where slug = any($2)
     on conflict ("venueId","tagId") do update set weight=excluded.weight`,
    [fixtureTag.rows[0]!.id, fixtureSlugs.venues],
  );
  const venue = await testPool.query<{ id: string }>(
    'select id from "Venue" where slug=$1',
    [fixtureSlugs.venues[0]],
  );
  const startAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  await testPool.query(
    `insert into "Event" (id,"venueId",title,"normalizedTitle",slug,"startAt",timezone,"isFree",status,"deduplicationKey","publishedAt","createdAt","updatedAt")
     values ($1,$2,'Evento público E2E','evento publico e2e',$3,$4,'America/Sao_Paulo',true,'PUBLISHED',$5,now(),now(),now())
     on conflict (slug) do update set "startAt"=excluded."startAt",status='PUBLISHED',"publishedAt"=now(),"updatedAt"=now()`,
    [
      randomUUID(),
      venue.rows[0]!.id,
      fixtureSlugs.event,
      startAt,
      `e2e:${fixtureSlugs.event}`,
    ],
  );
}
