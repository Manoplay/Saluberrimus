import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Regione } from './regione.entity';
import { RegioniService } from './regioni.service';

describe('RegioniService', () => {
  let service: RegioniService;
  const regioniRepository = { find: jest.fn() };

  beforeEach(async () => {
    regioniRepository.find.mockReset();
    regioniRepository.find.mockResolvedValue([
      { nome: 'Lazio' },
      { nome: 'Sicilia' },
    ]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RegioniService,
        {
          provide: getRepositoryToken(Regione),
          useValue: regioniRepository,
        },
      ],
    }).compile();

    service = module.get<RegioniService>(RegioniService);
  });

  it('returns existing region names in alphabetical order', async () => {
    await expect(service.findNames()).resolves.toEqual(['Lazio', 'Sicilia']);
    expect(regioniRepository.find).toHaveBeenCalledWith({
      select: { nome: true },
      order: { nome: 'ASC' },
    });
  });
});
