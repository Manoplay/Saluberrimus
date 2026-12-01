import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { FarmaciModule } from './farmaci/farmaci.module';
import { RegioniModule } from './regioni/regioni.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres' as const,
        host: getRequiredConfig(configService, 'DB_HOST'),
        port: Number(configService.get('DB_PORT') ?? 5432),
        username: getRequiredConfig(configService, 'DB_USERNAME'),
        password: getRequiredConfig(configService, 'DB_PASSWORD'),
        database: getRequiredConfig(configService, 'DB_DATABASE'),
        autoLoadEntities: true,
        synchronize: false,
        extra: { options: '-c default_transaction_read_only=on' },
      }),
    }),
    FarmaciModule,
    RegioniModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}

function getRequiredConfig(configService: ConfigService, key: string): string {
  const value = configService.get<string>(key);
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}
