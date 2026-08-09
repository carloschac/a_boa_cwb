import type { AgendaSourceRepository } from "../repositories/agenda-source-repository";
import type { CreateAgendaSourceInput } from "../domain/agenda-source";
import { createAgendaSourceSchema } from "../validation/agenda-source-schema";

export class CreateAgendaSource {
  constructor(private readonly repository: AgendaSourceRepository) {}

  execute(input: CreateAgendaSourceInput) {
    return this.repository.create(createAgendaSourceSchema.parse(input));
  }
}
