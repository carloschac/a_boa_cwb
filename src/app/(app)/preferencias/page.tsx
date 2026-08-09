import { savePreferences } from "@/features/personalization/actions";
import { requireUser } from "@/lib/auth/require-user";
import { getPrisma } from "@/lib/db/prisma";

export default async function PreferencesPage() {
  const user = await requireUser();
  const db = getPrisma();
  const [profile, categories, tags, neighborhoods] = await Promise.all([
    db.userPreferenceProfile.findUnique({
      where: { userId: user.id },
      include: { categories: true, tags: true, neighborhoods: true },
    }),
    db.category.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.tag.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
    db.neighborhood.findMany({ where: { active: true }, orderBy: { name: "asc" } }),
  ]);
  const selected = {
    categories: new Set(profile?.categories.map((item) => item.categoryId)),
    tags: new Set(profile?.tags.map((item) => item.tagId)),
    neighborhoods: new Set(profile?.neighborhoods.map((item) => item.neighborhoodId)),
    prices: new Set(profile?.priceLevels ?? []),
  };
  return (
    <section className="mx-auto max-w-3xl">
      <p className="text-sm font-semibold text-orange-400">Personalização</p>
      <h1 className="mt-2 text-3xl font-bold">Suas preferências</h1>
      <p className="text-muted mt-2">Escolha o que combina com você. É possível pular ou editar depois.</p>
      <form action={savePreferences} className="mt-8 space-y-7">
        <ChoiceGroup title="Categorias" name="categoryIds" options={categories} selected={selected.categories} />
        <ChoiceGroup title="Tags" name="tagIds" options={tags} selected={selected.tags} />
        <ChoiceGroup title="Bairros" name="neighborhoodIds" options={neighborhoods} selected={selected.neighborhoods} />
        <fieldset>
          <legend className="mb-3 text-lg font-semibold">Faixas de preço</legend>
          <div className="flex flex-wrap gap-3">
            {[1, 2, 3, 4].map((level) => (
              <label className="interactive-button flex min-h-11 items-center gap-2 rounded-lg px-4" key={level}>
                <input defaultChecked={selected.prices.has(level)} name="priceLevels" type="checkbox" value={level} />
                {"$".repeat(level)}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex flex-wrap gap-3">
          <button className="primary-action min-h-11 rounded-lg px-5 font-semibold" name="intent" value="save">Salvar preferências</button>
          <button className="interactive-button min-h-11 rounded-lg px-5" name="intent" value="skip">Pular por enquanto</button>
        </div>
      </form>
    </section>
  );
}

function ChoiceGroup({ title, name, options, selected }: {
  title: string;
  name: string;
  options: Array<{ id: string; name: string }>;
  selected: Set<string>;
}) {
  return (
    <fieldset>
      <legend className="mb-3 text-lg font-semibold">{title}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label className="surface-card flex min-h-11 items-center gap-3 rounded-lg px-4 py-2" key={option.id}>
            <input defaultChecked={selected.has(option.id)} name={name} type="checkbox" value={option.id} />
            {option.name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
