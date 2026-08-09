import { randomUUID } from "node:crypto";
import dotenv from "dotenv";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

dotenv.config({ path: ".env.local" });
const url = process.env.TEST_DATABASE_URL;
const describeDatabase = url ? describe : describe.skip;
const pool = url
  ? new pg.Pool({
      connectionString: url.replace(
        "sslmode=require",
        "sslmode=verify-full",
      ),
    })
  : null;
let client: pg.PoolClient;
const suffix = randomUUID();
const id = (name: string) => `it-${name}-${suffix}`;

describeDatabase("personalization and groups persistence", () => {
  beforeAll(async () => {
    client = await pool!.connect();
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO "User"(id,email,"globalRole","createdAt","updatedAt")
       VALUES($1,$2,'USER',now(),now())`,
      [id("user"), `${suffix}@example.test`],
    );
    await client.query(
      `INSERT INTO "City"(id,name,"stateCode","countryCode",slug,timezone,active,"createdAt","updatedAt")
       VALUES($1,'IT City','PR','BR',$2,'America/Sao_Paulo',true,now(),now())`,
      [id("city"), id("city")],
    );
    await client.query(
      `INSERT INTO "Neighborhood"(id,"cityId",name,slug,active,"createdAt","updatedAt")
       VALUES($1,$2,'IT Bairro',$3,true,now(),now())`,
      [id("neighborhood"), id("city"), id("neighborhood")],
    );
    await client.query(
      `INSERT INTO "Category"(id,name,slug,active,"createdAt","updatedAt")
       VALUES($1,'IT Categoria',$2,true,now(),now())`,
      [id("category"), id("category")],
    );
    for (const number of [1, 2]) {
      await client.query(
        `INSERT INTO "Venue"(id,"cityId","neighborhoodId","categoryId",name,slug,"addressLine","priceLevel",status,"createdAt","updatedAt")
         VALUES($1,$2,$3,$4,$5,$6,'Rua Teste',2,'PUBLISHED',now(),now())`,
        [
          id(`venue-${number}`),
          id("city"),
          id("neighborhood"),
          id("category"),
          `IT Venue ${number}`,
          id(`venue-${number}-slug`),
        ],
      );
    }
  });

  afterAll(async () => {
    await client.query("ROLLBACK");
    client.release();
    await pool!.end();
  });

  it("persiste preferências e favorito sem duplicidade", async () => {
    await client.query(
      `INSERT INTO "UserPreferenceProfile"(id,"userId","onboardingStatus","priceLevels","createdAt","updatedAt")
       VALUES($1,$2,'COMPLETED',ARRAY[2],now(),now())`,
      [id("profile"), id("user")],
    );
    await client.query(
      `INSERT INTO "UserPreferredCategory"("profileId","categoryId") VALUES($1,$2)`,
      [id("profile"), id("category")],
    );
    await client.query(
      `INSERT INTO "FavoriteVenue"(id,"userId","venueId") VALUES($1,$2,$3)`,
      [id("favorite"), id("user"), id("venue-1")],
    );
    const profile = await client.query(
      `SELECT "priceLevels" FROM "UserPreferenceProfile" WHERE id=$1`,
      [id("profile")],
    );
    expect(profile.rows[0].priceLevels).toEqual([2]);
    await client.query("SAVEPOINT duplicate_favorite");
    await expect(
      client.query(
        `INSERT INTO "FavoriteVenue"(id,"userId","venueId") VALUES($1,$2,$3)`,
        [randomUUID(), id("user"), id("venue-1")],
      ),
    ).rejects.toMatchObject({ code: "23505" });
    await client.query("ROLLBACK TO SAVEPOINT duplicate_favorite");
  });

  it("persiste sessão, participante, opções, voto, veto e giro", async () => {
    await client.query(
      `INSERT INTO "GroupSession"(id,"hostUserId",title,"publicToken","allowVeto","createdAt","updatedAt")
       VALUES($1,$2,'IT Group',$3,true,now(),now())`,
      [id("group"), id("user"), id("token")],
    );
    await client.query(
      `INSERT INTO "GroupParticipant"(id,"sessionId","userId","displayName","isHost","createdAt","updatedAt")
       VALUES($1,$2,$3,'Host',true,now(),now())`,
      [id("participant"), id("group"), id("user")],
    );
    await client.query(
      `INSERT INTO "GroupOption"(id,"sessionId","venueId")
       VALUES($1,$2,$3),($4,$2,$5)`,
      [
        id("option-1"),
        id("group"),
        id("venue-1"),
        id("option-2"),
        id("venue-2"),
      ],
    );
    await client.query(
      `INSERT INTO "GroupVote"(id,"participantId","optionId") VALUES($1,$2,$3)`,
      [randomUUID(), id("participant"), id("option-1")],
    );
    await client.query(
      `INSERT INTO "GroupVeto"(id,"participantId","optionId") VALUES($1,$2,$3)`,
      [randomUUID(), id("participant"), id("option-2")],
    );
    await client.query(
      `INSERT INTO "RouletteSpin"(id,"sessionId","executedById","winningOptionId","eligibleOptionIds")
       VALUES($1,$2,$3,$4,$5::jsonb)`,
      [
        randomUUID(),
        id("group"),
        id("participant"),
        id("option-1"),
        JSON.stringify([id("option-1")]),
      ],
    );
    const result = await client.query(
      `SELECT
       (SELECT count(*) FROM "GroupVote" v JOIN "GroupOption" o ON o.id=v."optionId" WHERE o."sessionId"=$1) votes,
       (SELECT count(*) FROM "RouletteSpin" WHERE "sessionId"=$1) spins`,
      [id("group")],
    );
    expect(Number(result.rows[0].votes)).toBe(1);
    expect(Number(result.rows[0].spins)).toBe(1);
  });
});
