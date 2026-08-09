"use client";

import { useState } from "react";
import { Field, TextArea } from "@/components/admin/admin-ui";

export function OpenBarFields({
  defaultChecked = false,
  description,
  startLocal,
  endLocal,
}: {
  defaultChecked?: boolean;
  description?: string | null;
  startLocal?: string | null;
  endLocal?: string | null;
}) {
  const [enabled, setEnabled] = useState(defaultChecked);
  return (
    <fieldset className="grid gap-4 sm:col-span-2 sm:grid-cols-2">
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          className="size-4 accent-orange-500"
          name="hasOpenBar"
          type="checkbox"
          checked={enabled}
          onChange={(event) => setEnabled(event.target.checked)}
        />
        Possui open bar
      </label>
      {enabled && (
        <>
          <TextArea
            label="Descrição do open bar"
            name="openBarDescription"
            defaultValue={description}
          />
          <Field
            label="Início do open bar"
            name="openBarStartLocal"
            type="datetime-local"
            defaultValue={startLocal}
          />
          <Field
            label="Fim do open bar"
            name="openBarEndLocal"
            type="datetime-local"
            defaultValue={endLocal}
          />
        </>
      )}
    </fieldset>
  );
}
