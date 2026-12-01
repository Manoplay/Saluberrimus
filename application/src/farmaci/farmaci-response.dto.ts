import { Farmaco } from './farmaco.entity';
import { Regione } from '../regioni/regione.entity';

export type FarmacoDto = Omit<Farmaco, 'regioneNome' | 'aic'>;

export interface FarmaciResponseDto {
  regione: Regione;
  farmaci: FarmacoDto[];
}
