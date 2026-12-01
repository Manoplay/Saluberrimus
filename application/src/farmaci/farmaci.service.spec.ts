import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ILike } from 'typeorm';
import { Regione } from '../regioni/regione.entity';
import { FarmaciService } from './farmaci.service';
import { Farmaco } from './farmaco.entity';

describe('FarmaciService', () => {
  let service: FarmaciService;
  const farmaciRepository = { find: jest.fn() };
  const regioniRepository = { findOne: jest.fn() };

  beforeEach(async () => {
    farmaciRepository.find.mockReset();
    regioniRepository.findOne.mockReset();
    regioniRepository.findOne.mockResolvedValue(null);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FarmaciService,
        {
          provide: getRepositoryToken(Farmaco),
          useValue: farmaciRepository,
        },
        {
          provide: getRepositoryToken(Regione),
          useValue: regioniRepository,
        },
      ],
    }).compile();

    service = module.get<FarmaciService>(FarmaciService);
  });

  it('returns region metadata and applies regional overrides by AIC', async () => {
    const aifaAspirina = createFarmaco('Aspirina', 'AIFA', '001');
    const lazioAspirina = createFarmaco('Aspirina', 'Lazio', '001');
    const aifaTachipirina = createFarmaco('Tachipirina', 'AIFA', '002');
    const lazio = createRegione('Lazio');
    regioniRepository.findOne.mockResolvedValue(lazio);
    farmaciRepository.find.mockResolvedValue([
      aifaAspirina,
      lazioAspirina,
      aifaTachipirina,
    ]);

    const response = await service.searchByNomeAndRegione(' a ', ' lazio ');

    expect(response).toEqual({
      regione: lazio,
      farmaci: [publicFarmaco(lazioAspirina), publicFarmaco(aifaTachipirina)],
    });
    expect(regioniRepository.findOne).toHaveBeenCalledWith({
      where: { nome: ILike('lazio') },
    });
    expect(farmaciRepository.find).toHaveBeenCalledWith({
      where: [
        { nome: ILike('%a%'), regioneNome: ILike('lazio') },
        { nome: ILike('%a%'), regioneNome: ILike('AIFA') },
      ],
    });
  });

  it('returns an empty metadata placeholder if the region is unknown', async () => {
    farmaciRepository.find.mockResolvedValue([]);

    const response = await service.searchByNomeAndRegione(
      'Aspirina',
      'Nuova regione',
    );

    expect(response.regione).toEqual({
      nome: 'Nuova regione',
      costoTicketBase: null,
      urlProntuario: null,
      costoTicketEsenti: null,
      noteRegionali: null,
    });
    expect(response.farmaci).toEqual([]);
  });
});

function createFarmaco(
  nome: string,
  regioneNome: string,
  aic: string,
): Farmaco {
  return {
    nome,
    regioneNome,
    aic,
    prezzoRiferimento: '10.00',
    prezzoAlPubblico: '12.00',
    classe: 'A',
    principioAttivo: 'principio attivo',
    fornitura: 'fornitura',
    carente: false,
    note: '',
  };
}

function createRegione(nome: string): Regione {
  return {
    nome,
    costoTicketBase: '2.00',
    urlProntuario: 'https://example.test/prontuario',
    costoTicketEsenti: '0',
    noteRegionali: 'Note',
  };
}

function publicFarmaco(farmaco: Farmaco): Omit<Farmaco, 'regioneNome' | 'aic'> {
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
