import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { FarmaciService } from './farmaci.service';
import {
  FarmacoEquivalenteDto,
  FarmaciResponseDto,
} from './farmaci-response.dto';

@Controller('farmaci')
export class FarmaciController {
  constructor(private readonly farmaciService: FarmaciService) {}

  @Get('equivalenti')
  findEquivalentMedicines(
    @Query('gruppo') gruppo?: string,
    @Query('classe') classe?: string,
    @Query('nome') nome?: string,
  ): Promise<FarmacoEquivalenteDto[]> {
    if (!gruppo?.trim()) {
      throw new BadRequestException(
        'The "gruppo" query parameter is required',
      );
    }
    if (!classe?.trim()) {
      throw new BadRequestException(
        'The "classe" query parameter is required',
      );
    }
    if (!nome?.trim()) {
      throw new BadRequestException('The "nome" query parameter is required');
    }

    const normalizedClass = classe.trim().toUpperCase();
    if (!['A', 'C', 'H'].includes(normalizedClass)) {
      throw new BadRequestException('The "classe" query parameter is invalid');
    }

    return this.farmaciService.findEquivalentMedicines(
      gruppo.trim(),
      normalizedClass,
      nome.trim(),
    );
  }

  @Get()
  searchByNome(
    @Query('nome') nome?: string,
    @Query('regione') regione?: string,
  ): Promise<FarmaciResponseDto> {
    if (!nome?.trim()) {
      throw new BadRequestException('The "nome" query parameter is required');
    }
    if (!regione?.trim()) {
      throw new BadRequestException(
        'The "regione" query parameter is required',
      );
    }

    return this.farmaciService.searchByNomeAndRegione(nome, regione);
  }
}
