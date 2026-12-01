import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import * as request from 'supertest';
import { FarmaciController } from './farmaci.controller';
import { FarmaciService } from './farmaci.service';

describe('FarmaciController', () => {
  let app: INestApplication;
  const searchByNomeAndRegione = jest.fn();
  const findEquivalentMedicines = jest.fn();

  beforeEach(async () => {
    searchByNomeAndRegione.mockReset();
    findEquivalentMedicines.mockReset();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FarmaciController],
      providers: [
        {
          provide: FarmaciService,
          useValue: { searchByNomeAndRegione, findEquivalentMedicines },
        },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('returns matching records for nome and regione', async () => {
    const response = {
      regione: {
        nome: 'Lazio',
        costoTicketBase: '2.00',
        urlProntuario: null,
        costoTicketEsenti: '0',
        noteRegionali: null,
      },
      farmaci: [{ nome: 'Aspirina' }],
    };
    searchByNomeAndRegione.mockResolvedValue(response);

    await request(app.getHttpServer())
      .get('/farmaci?nome=aspirina&regione=Lazio')
      .expect(200)
      .expect(response);

    expect(searchByNomeAndRegione).toHaveBeenCalledWith('aspirina', 'Lazio');
  });

  it('requires nome and regione query parameters', async () => {
    await request(app.getHttpServer()).get('/farmaci').expect(400);
    await request(app.getHttpServer())
      .get('/farmaci?nome=aspirina')
      .expect(400);
    expect(searchByNomeAndRegione).not.toHaveBeenCalled();
  });

  it('returns equivalent medicines for a group and class', async () => {
    const equivalents = [{ nome: 'Farmaco', prezzo: 1.25 }];
    findEquivalentMedicines.mockResolvedValue(equivalents);

    await request(app.getHttpServer())
      .get('/farmaci/equivalenti?gruppo=GR1&classe=a&nome=Farmaco')
      .expect(200)
      .expect(equivalents);

    expect(findEquivalentMedicines).toHaveBeenCalledWith(
      'GR1',
      'A',
      'Farmaco',
    );
  });

  it('requires a valid group and class for equivalence searches', async () => {
    await request(app.getHttpServer())
      .get('/farmaci/equivalenti?gruppo=GR1')
      .expect(400);
    await request(app.getHttpServer())
      .get('/farmaci/equivalenti?gruppo=GR1&classe=invalid')
      .expect(400);
    await request(app.getHttpServer())
      .get('/farmaci/equivalenti?gruppo=GR1&classe=A')
      .expect(400);
    expect(findEquivalentMedicines).not.toHaveBeenCalled();
  });
});
