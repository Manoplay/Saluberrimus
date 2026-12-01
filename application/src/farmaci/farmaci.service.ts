import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import { Farmaco } from './farmaco.entity';
import {
  FarmacoDto,
  FarmacoEquivalenteDto,
  FarmaciResponseDto,
} from './farmaci-response.dto';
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
      farmaci: farmaci.map(toFarmacoDto),
    };
  }

  async findEquivalentMedicines(
    gruppoEquivalenza: string,
    classe: string,
    nomeEscluso: string,
  ): Promise<FarmacoEquivalenteDto[]> {
    const farmaci = await this.farmaciRepository.find({
      where: {
        gruppoEquivalenza: gruppoEquivalenza.trim(),
        classe: classe.trim(),
      },
    });

    return farmaci
      .filter(
        (farmaco) =>
          normalizeMedicineName(farmaco.nome) !==
          normalizeMedicineName(nomeEscluso),
      )
      .map((farmaco) => ({
        nome: farmaco.nome,
        prezzo: calculatePriceDifference(farmaco),
      }))
      .sort((first, second) => {
        if (first.prezzo === null) {
          return second.prezzo === null ? compareNames(first, second) : 1;
        }
        if (second.prezzo === null) {
          return -1;
        }
        return first.prezzo - second.prezzo || compareNames(first, second);
      });
  }
}

function compareNames(
  first: FarmacoEquivalenteDto,
  second: FarmacoEquivalenteDto,
): number {
  return first.nome.localeCompare(second.nome, 'it-IT');
}

function normalizeMedicineName(value: string): string {
  return value
    .normalize('NFKC')
    .trim()
    .replace(/\s+/gu, ' ')
    .toLocaleLowerCase('it-IT');
}

function calculatePriceDifference(farmaco: Farmaco): number | null {
  if (farmaco.prezzoRiferimento === null) {
    return 0;
  }

  const referencePrice = Number(farmaco.prezzoRiferimento);
  if (!Number.isFinite(referencePrice)) {
    return null;
  }
  if (referencePrice === 0) {
    return 0;
  }

  const publicPrice = Number(farmaco.prezzoAlPubblico);
  if (
    farmaco.prezzoAlPubblico === null ||
    !Number.isFinite(publicPrice)
  ) {
    return null;
  }

  return Number(Math.max(publicPrice - referencePrice, 0).toFixed(2));
}

function toFarmacoDto(farmaco: Farmaco): FarmacoDto {
  return {
    nome: farmaco.nome,
    prezzoRiferimento: farmaco.prezzoRiferimento,
    prezzoAlPubblico: farmaco.prezzoAlPubblico,
    classe: farmaco.classe,
    principioAttivo: farmaco.principioAttivo,
    fornitura: farmaco.fornitura,
    carente: farmaco.carente,
    note: farmaco.note,
    gruppoEquivalenza: farmaco.gruppoEquivalenza,
  };
}
