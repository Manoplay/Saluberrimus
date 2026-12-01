import { BadRequestException, Controller, Get, Query } from '@nestjs/common';
import { FarmaciService } from './farmaci.service';
import { FarmaciResponseDto } from './farmaci-response.dto';

@Controller('farmaci')
export class FarmaciController {
  constructor(private readonly farmaciService: FarmaciService) {}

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
