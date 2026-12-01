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
});
