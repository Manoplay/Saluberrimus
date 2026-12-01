import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Regione } from './regione.entity';

@Injectable()
export class RegioniService {
  constructor(
    @InjectRepository(Regione)
    private readonly regioniRepository: Repository<Regione>,
  ) {}

  async findNames(): Promise<string[]> {
    const regioni = await this.regioniRepository.find({
      select: { nome: true },
      order: { nome: 'ASC' },
    });

    return regioni.map(({ nome }) => nome);
  }
}
