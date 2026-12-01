import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Farmaco } from './farmaco.entity';
import { FarmaciResponseDto } from './farmaci-response.dto';
import { Regione } from '../regioni/regione.entity';

@Injectable()
export class FarmaciService {
  constructor(
    @InjectRepository(Farmaco)
    private readonly farmaciRepository: Repository<Farmaco>,
    @InjectRepository(Regione)
    private readonly regioniRepository: Repository<Regione>,
  ) {}

  async searchByNomeAndRegione(
    nome: string,
    regione: string,
  ): Promise<FarmaciResponseDto> {
    const [regionMetadata, farmaci] = await Promise.all([
      this.regioniRepository.findOne({
        where: { nome: ILike(regione.trim()) },
      }),
      this.farmaciRepository.find({
        where: [
          { nome: ILike(`%${nome.trim()}%`) },
          { principioAttivo: ILike(`%${nome.trim()}%`) },
        ],
      }),
    ]);

    return {
      regione:
        regionMetadata ??
        Object.assign(new Regione(), {
          nome: regione.trim(),
          costoTicketBase: null,
          urlProntuario: null,
          costoTicketEsenti: null,
          noteRegionali: null,
        }),
      farmaci,
    };
  }
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase('it-IT');
}

function toFarmacoDto(farmaco: Farmaco) {
  return {
    nome: farmaco.nome,
    prezzoRiferimento: farmaco.prezzoRiferimento,
    prezzoAlPubblico: farmaco.prezzoAlPubblico,
    classe: farmaco.classe,
    principioAttivo: farmaco.principioAttivo,
    fornitura: farmaco.fornitura,
    carente: farmaco.carente,
    note: farmaco.note,
  };
}
