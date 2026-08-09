"use client";

import { useEffect } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { PersistentForm } from "@/components/forms/persistent-form";
import { FormField, FormSection, FormSelect, FormTextArea } from "@/components/forms/form-ui";
import { completeBrandForm } from "@/features/forms/completion-actions";
import { brandCompletionSchema, type BrandFormValues } from "@/features/forms/form-schemas";

const slugify = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function VenueBrandForm({ id = null, record }: { id?: string | null; record?: { name: string; slug: string; description: string | null; websiteUrl: string | null; status: string } }) {
  const form = useForm<BrandFormValues>({ resolver: zodResolver(brandCompletionSchema) as Resolver<BrandFormValues>, mode: "onBlur", defaultValues: { name: record?.name ?? "", slug: record?.slug ?? "", description: record?.description ?? "", websiteUrl: record?.websiteUrl ?? "", status: (record?.status as BrandFormValues["status"]) ?? "ACTIVE" } });
  const name = useWatch({ control: form.control, name: "name" });
  useEffect(() => { if (id) return; const timer = setTimeout(() => { if (!form.getValues("slug")) form.setValue("slug", slugify(name)); }, 150); return () => clearTimeout(timer); }, [form, id, name]);
  return <PersistentForm form={form} formType={id ? "BRAND_EDIT" : "BRAND_CREATE"} onComplete={(values) => completeBrandForm(id, values)} returnTo="/admin/marcas" targetEntityId={id}><FormSection id="brand-basic" title="Informações da marca"><FormField label="Nome" name="name" required /><FormField description={id ? "A alteração do nome não muda o slug." : "Sugerido automaticamente até a edição manual."} label="Slug" name="slug" required /><FormTextArea className="sm:col-span-2" label="Descrição" name="description" /><FormField label="Site oficial" name="websiteUrl" type="url" /><FormSelect label="Status" name="status" required><option value="ACTIVE">Ativa</option><option value="INACTIVE">Inativa</option><option value="ARCHIVED">Arquivada</option></FormSelect></FormSection></PersistentForm>;
}
