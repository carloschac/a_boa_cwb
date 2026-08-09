import { fixtureSlugs, testPool } from "./test-database";

export default async function globalTeardown() {
  const users = await testPool.query<{ id: string }>(
    `select id from "User" where email like 'e2e-%@example.test'`,
  );
  const userIds = users.rows.map(({ id }) => id);
  if (userIds.length) {
    const sources = await testPool.query<{ id: string }>(
      `select id from "AgendaSource" where "createdById" = any($1)`,
      [userIds],
    );
    const sourceIds = sources.rows.map(({ id }) => id);
    if (sourceIds.length) {
      await testPool.query(`delete from "ImportedEventDraft" where "agendaSourceId" = any($1)`, [sourceIds]);
    }
    await testPool.query(`delete from "CrawlRun" where "triggeredById" = any($1)`, [userIds]);
    if (sourceIds.length) await testPool.query(`delete from "AgendaSource" where id = any($1)`, [sourceIds]);
    await testPool.query(`delete from "AuditLog" where "actorUserId" = any($1)`, [userIds]);
    await testPool.query(
      `delete from "GroupSession" where "hostUserId" = any($1)`,
      [userIds],
    );
    await testPool.query(`delete from "User" where id = any($1)`, [userIds]);
  }
  await testPool.query('delete from "Event" where slug=$1', [
    fixtureSlugs.event,
  ]);
  for (const slug of fixtureSlugs.venues)
    await testPool.query('delete from "Venue" where slug=$1', [slug]);
  await testPool.query('delete from "Category" where slug=$1', [
    fixtureSlugs.category,
  ]);
  await testPool.query('delete from "Tag" where slug=$1', [fixtureSlugs.tag]);
  await testPool.query('delete from "Neighborhood" where slug=$1', [
    fixtureSlugs.neighborhood,
  ]);
  await testPool.query('delete from "City" where slug=$1', [fixtureSlugs.city]);
  await testPool.end();
}
