import { Farmaco } from './farmaco.entity';
import { Regione } from '../regioni/regione.entity';

export type FarmacoDto = Omit<Farmaco, 'regioneNome' | 'aic'>;

export interface FarmacoEquivalenteDto {
  nome: string;
  prezzo: number | null;
}

export interface FarmaciResponseDto {
  regione: Regione;
  farmaci: FarmacoDto[];
}
