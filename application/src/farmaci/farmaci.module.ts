import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Farmaco } from './farmaco.entity';
import { FarmaciController } from './farmaci.controller';
import { FarmaciService } from './farmaci.service';
import { Regione } from '../regioni/regione.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Farmaco, Regione])],
  controllers: [FarmaciController],
  providers: [FarmaciService],
})
export class FarmaciModule {}
