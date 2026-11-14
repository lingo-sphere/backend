import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import { MODULE_METADATA } from '@nestjs/common/constants';
import { PracticeServiceModule } from './practice-service.module';
import { PracticeServiceController } from './practice-service.controller';
import { PracticeServiceService } from './practice-service.service';

describe('PracticeServiceModule dependency visibility', () => {
  it('resolves the real controller and facade through the imported modules', async () => {
    const builder = Test.createTestingModule({ imports: [PracticeServiceModule] });
    const visited = new Set<unknown>();

    // Keep the actual module boundaries and exports. Replace leaf providers
    // so this wiring check does not connect to MongoDB, Redis or RabbitMQ.
    async function stubProviders(input: any): Promise<void> {
      let definition = await input;
      if (definition?.forwardRef) definition = definition.forwardRef();
      if (!definition || visited.has(definition)) return;
      visited.add(definition);
      const moduleType = definition.module || definition;
      const providers = [
        ...(Reflect.getMetadata(MODULE_METADATA.PROVIDERS, moduleType) || []),
        ...(definition.providers || []),
      ];
      for (const provider of providers) {
        const token = provider.provide || provider;
        if (token !== PracticeServiceService) {
          builder.overrideProvider(token).useValue(
            provider.useValue ?? { close: async () => undefined },
          );
        }
      }
      const imports = [
        ...(Reflect.getMetadata(MODULE_METADATA.IMPORTS, moduleType) || []),
        ...(definition.imports || []),
      ];
      for (const imported of imports) await stubProviders(imported);
    }

    await stubProviders(PracticeServiceModule);
    const module = await builder.compile();
    try {
      expect(module.get(PracticeServiceController)).toBeInstanceOf(PracticeServiceController);
      expect(module.get(PracticeServiceService)).toBeInstanceOf(PracticeServiceService);
    } finally {
      await module.close();
    }
  });
});
