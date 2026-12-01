import { Controller, Get } from '@nestjs/common';
import { RegioniService } from './regioni.service';

@Controller('regioni')
export class RegioniController {
  constructor(private readonly regioniService: RegioniService) {}

  @Get()
  findAll(): Promise<string[]> {
    return this.regioniService.findNames();
  }
}
