import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'regioni' })
export class Regione {
  @PrimaryColumn({ name: 'nome', type: 'text' })
  nome: string;

  @Column({ name: 'costo_ticket_base', type: 'numeric', nullable: true })
  costoTicketBase: string | null;

  @Column({ name: 'url_prontuario', type: 'text', nullable: true })
  urlProntuario: string | null;

  @Column({ name: 'costo_ticket_esenti', type: 'numeric', nullable: true })
  costoTicketEsenti: string | null;

  @Column({ name: 'note_regionali', type: 'text', nullable: true })
  noteRegionali: string | null;
}
