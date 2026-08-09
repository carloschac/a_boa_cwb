import { Checkbox, Field, SelectField, SubmitButton } from "./admin-ui";

type BasicRecord = { name: string; slug: string; active: boolean };

export function CityForm({
  action,
  record,
}: {
  action: (formData: FormData) => void | Promise<void>;
  record?: BasicRecord & {
    stateCode: string;
    countryCode: string;
    timezone: string;
  };
}) {
  return (
    <form
      action={action}
      className="grid gap-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5 sm:grid-cols-2"
    >
      <Field label="Nome" name="name" defaultValue={record?.name} required />
      <Field label="Slug" name="slug" defaultValue={record?.slug} required />
      <Field
        label="UF"
        name="stateCode"
        defaultValue={record?.stateCode ?? "PR"}
        required
      />
      <Field
        label="Pais"
        name="countryCode"
        defaultValue={record?.countryCode ?? "BR"}
        required
      />
      <Field
        label="Timezone"
        name="timezone"
        defaultValue={record?.timezone ?? "America/Sao_Paulo"}
        required
      />
      <div className="flex items-end">
        <Checkbox
          label="Ativa"
          name="active"
          defaultChecked={record?.active ?? true}
        />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton />
      </div>
    </form>
  );
}

export function NeighborhoodForm({
  action,
  cities,
  record,
}: {
  action: (formData: FormData) => void | Promise<void>;
  cities: Array<{ id: string; name: string }>;
  record?: BasicRecord & { cityId: string };
}) {
  return (
    <form
      action={action}
      className="grid gap-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5 sm:grid-cols-2"
    >
      <SelectField
        label="Cidade"
        name="cityId"
        defaultValue={record?.cityId}
        required
      >
        <option value="">Selecione</option>
        {cities.map((city) => (
          <option key={city.id} value={city.id}>
            {city.name}
          </option>
        ))}
      </SelectField>
      <Field label="Nome" name="name" defaultValue={record?.name} required />
      <Field label="Slug" name="slug" defaultValue={record?.slug} required />
      <div className="flex items-end">
        <Checkbox
          label="Ativo"
          name="active"
          defaultChecked={record?.active ?? true}
        />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton />
      </div>
    </form>
  );
}

export function CategoryForm({
  action,
  record,
}: {
  action: (formData: FormData) => void | Promise<void>;
  record?: BasicRecord;
}) {
  return (
    <form
      action={action}
      className="grid gap-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5 sm:grid-cols-2"
    >
      <Field label="Nome" name="name" defaultValue={record?.name} required />
      <Field label="Slug" name="slug" defaultValue={record?.slug} required />
      <Checkbox
        label="Ativa"
        name="active"
        defaultChecked={record?.active ?? true}
      />
      <div className="sm:col-span-2">
        <SubmitButton />
      </div>
    </form>
  );
}

export function TagForm({
  action,
  record,
}: {
  action: (formData: FormData) => void | Promise<void>;
  record?: BasicRecord & { category: string };
}) {
  return (
    <form
      action={action}
      className="grid gap-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5 sm:grid-cols-2"
    >
      <Field label="Nome" name="name" defaultValue={record?.name} required />
      <Field label="Slug" name="slug" defaultValue={record?.slug} required />
      <Field
        label="Grupo da tag"
        name="category"
        defaultValue={record?.category}
        placeholder="ambiente, musica, contexto"
        required
      />
      <div className="flex items-end">
        <Checkbox
          label="Ativa"
          name="active"
          defaultChecked={record?.active ?? true}
        />
      </div>
      <div className="sm:col-span-2">
        <SubmitButton />
      </div>
    </form>
  );
}
