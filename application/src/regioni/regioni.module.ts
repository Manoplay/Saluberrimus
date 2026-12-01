import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Regione } from './regione.entity';
import { RegioniController } from './regioni.controller';
import { RegioniService } from './regioni.service';

@Module({
  imports: [TypeOrmModule.forFeature([Regione])],
  controllers: [RegioniController],
  providers: [RegioniService],
})
export class RegioniModule {}
