import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is required to run the seed");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const neighborhoods = [
  ["Centro", "centro"],
  ["São Francisco", "sao-francisco"],
  ["Batel", "batel"],
  ["Rebouças", "reboucas"],
  ["Agua Verde", "agua-verde"],
  ["Jardim Botânico", "jardim-botanico"],
  ["Bigorrilho", "bigorrilho"],
] as const;
const categories = [
  ["Bar", "bar"],
  ["Casa de shows", "casa-de-shows"],
  ["Centro cultural", "centro-cultural"],
  ["Cafe", "cafe"],
] as const;
const tags = [
  ["Musica ao vivo", "musica-ao-vivo", "musica"],
  ["Alternativo", "alternativo", "ambiente"],
  ["Ao ar livre", "ao-ar-livre", "ambiente"],
  ["Para conversar", "para-conversar", "contexto"],
  ["Dancar", "dancar", "contexto"],
  ["Gratuito", "gratuito", "preco"],
] as const;

async function main() {
  await prisma.user.upsert({
    where: { email: "admin.seed@aboacwb.local" },
    update: { globalRole: "ADMIN" },
    create: {
      email: "admin.seed@aboacwb.local",
      name: "Administrador do seed",
      globalRole: "ADMIN",
    },
  });
  const city = await prisma.city.upsert({
    where: { slug: "curitiba-pr" },
    update: { name: "Curitiba", active: true },
    create: {
      name: "Curitiba",
      stateCode: "PR",
      countryCode: "BR",
      slug: "curitiba-pr",
      timezone: "America/Sao_Paulo",
    },
  });
  for (const [name, slug] of neighborhoods) {
    await prisma.neighborhood.upsert({
      where: { cityId_slug: { cityId: city.id, slug } },
      update: { name, active: true },
      create: { cityId: city.id, name, slug },
    });
  }
  for (const [name, slug] of categories) {
    await prisma.category.upsert({
      where: { slug },
      update: { name, active: true },
      create: { name, slug },
    });
  }
  for (const [name, slug, category] of tags) {
    await prisma.tag.upsert({
      where: { slug },
      update: { name, category, active: true },
      create: { name, slug, category },
    });
  }
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (error: unknown) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
