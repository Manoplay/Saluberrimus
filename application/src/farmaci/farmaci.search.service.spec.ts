import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ILike } from 'typeorm';
import { Regione } from '../regioni/regione.entity';
import { Farmaco } from './farmaco.entity';
import { FarmaciService } from './farmaci.service';

describe('FarmaciService search fields', () => {
  let service: FarmaciService;
  const farmaciRepository = { find: jest.fn() };
  const regioniRepository = { findOne: jest.fn() };

  beforeEach(async () => {
    farmaciRepository.find.mockReset().mockResolvedValue([]);
    regioniRepository.findOne.mockReset().mockResolvedValue(null);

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

  it('searches both medicine name and active ingredient', async () => {
    await service.searchByNomeAndRegione('  aspirina  ', 'Lazio');

    expect(farmaciRepository.find).toHaveBeenCalledWith({
      where: [
        { nome: ILike('%aspirina%') },
        { principioAttivo: ILike('%aspirina%') },
      ],
    });
  });

  it('includes the equivalence group in medicine search results', async () => {
    farmaciRepository.find.mockResolvedValue([
      createFarmaco('Farmaco', '10.00', '8.00'),
    ]);

    const response = await service.searchByNomeAndRegione('farmaco', 'Lazio');

    expect(response.farmaci[0].gruppoEquivalenza).toBe('GR1');
  });

  it('returns equivalent medicines ordered by public-reference price difference', async () => {
    farmaciRepository.find.mockResolvedValue([
      createFarmaco('Prezzo più alto', '10.00', '7.00'),
      createFarmaco('Prezzo più basso', '8.00', '7.00'),
      createFarmaco('Copertura nulla', '10.00', null),
      createFarmaco('Copertura zero', '10.00', '0.00'),
      createFarmaco('Prezzo non disponibile', null, '7.00'),
    ]);

    await expect(
      service.findEquivalentMedicines('GR1', 'A', 'Farmaco selezionato'),
    ).resolves.toEqual([
      { nome: 'Copertura nulla', prezzo: 0 },
      { nome: 'Copertura zero', prezzo: 0 },
      { nome: 'Prezzo più basso', prezzo: 1 },
      { nome: 'Prezzo più alto', prezzo: 3 },
      { nome: 'Prezzo non disponibile', prezzo: null },
    ]);
    expect(farmaciRepository.find).toHaveBeenCalledWith({
      where: { gruppoEquivalenza: 'GR1', classe: 'A' },
    });
  });

  it('excludes the selected medicine even when whitespace differs', async () => {
    farmaciRepository.find.mockResolvedValue([
      createFarmaco('Farmaco selezionato', '10.00', '7.00'),
      createFarmaco('Altro farmaco', '9.00', '7.00'),
    ]);

    await expect(
      service.findEquivalentMedicines(
        'GR1',
        'A',
        '  Farmaco selezionato  ',
      ),
    ).resolves.toEqual([{ nome: 'Altro farmaco', prezzo: 2 }]);
  });
});

function createFarmaco(
  nome: string,
  prezzoAlPubblico: string | null,
  prezzoRiferimento: string | null,
): Farmaco {
  return {
    nome,
    aic: '123',
    prezzoAlPubblico,
    prezzoRiferimento,
    classe: 'A',
    principioAttivo: 'principio',
    fornitura: 'fornitura',
    carente: false,
    note: '',
    gruppoEquivalenza: 'GR1',
  };
}
