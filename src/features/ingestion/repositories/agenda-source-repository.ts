import type {
  AgendaSourceRecord,
  CreateAgendaSourceInput,
} from "../domain/agenda-source";

export interface AgendaSourceRepository {
  create(input: CreateAgendaSourceInput): Promise<AgendaSourceRecord>;
  findById(id: string): Promise<AgendaSourceRecord | null>;
}
