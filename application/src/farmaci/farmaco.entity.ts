import { ViewColumn, ViewEntity } from 'typeorm';

@ViewEntity({
  name: 'farmaci',
  expression: `
    SELECT
      nome,
      aic,
      prezzo_riferimento,
      prezzo_al_pubblico,
      classe,
      principio_attivo,
      fornitura,
      carente,
      note,
      gruppo_equivalenza
    FROM farmaci
  `,
})
export class Farmaco {
  @ViewColumn({ name: 'nome' })
  nome: string;

  @ViewColumn({ name: 'aic' })
  readonly aic: string;

  @ViewColumn({ name: 'prezzo_riferimento' })
  prezzoRiferimento: string | null;

  @ViewColumn({ name: 'prezzo_al_pubblico' })
  prezzoAlPubblico: string | null;

  @ViewColumn({ name: 'classe' })
  classe: string;

  @ViewColumn({ name: 'principio_attivo' })
  principioAttivo: string;

  @ViewColumn({ name: 'fornitura' })
  fornitura: string;

  @ViewColumn({ name: 'carente' })
  carente: boolean;

  @ViewColumn({ name: 'note' })
  note: string;

  @ViewColumn({ name: 'gruppo_equivalenza' })
  gruppoEquivalenza: string | null;
}
