// Service quét metadata toàn bộ Controller trên API Gateway làm nguồn sự thật cho danh mục quyền hạn RBAC.

import { Injectable, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { MetadataScanner, ModulesContainer, Reflector } from '@nestjs/core';
import { GatewayRootController } from '@apps/api-gateway/src/controllers/gateway-root.controller';
import { IS_PUBLIC_KEY, RESPONSE_MESSAGE_KEY, ROLES_KEY, UserRole } from '@libs/common/src';

export interface DiscoveredGatewayRoute {
  method: string;
  api_path: string;
  module: string;
  is_public: boolean;
  required_roles: string[];
  default_name: string;
  default_description: string;
}

const REQUEST_METHOD_MAP: Partial<Record<RequestMethod, string>> = {
  [RequestMethod.GET]: 'GET',
  [RequestMethod.POST]: 'POST',
  [RequestMethod.PUT]: 'PUT',
  [RequestMethod.PATCH]: 'PATCH',
  [RequestMethod.DELETE]: 'DELETE',
};

const METHOD_ACTION_LABELS: Record<string, string> = {
  GET: 'Xem/Truy vấn',
  POST: 'Tạo/Thực thi',
  PUT: 'Cập nhật',
  PATCH: 'Cập nhật một phần',
  DELETE: 'Xóa',
};

function toPathList(rawPath: unknown): string[] {
  if (typeof rawPath === 'string') return [rawPath];
  if (Array.isArray(rawPath)) {
    return rawPath.filter((p): p is string => typeof p === 'string');
  }
  return [''];
}

function normalizeRoutePath(prefix: string, subpath: string): string {
  const combined = `/${prefix}/${subpath}`.replace(/\/+/g, '/');
  if (combined.length > 1 && combined.endsWith('/')) {
    return combined.slice(0, -1);
  }
  return combined;
}

const FLASHCARD_DECK_ADMIN_PATHS = new Set<string>([
  '/vocabulary/flashcards/decks',
  '/vocabulary/flashcards/decks/:id',
  '/vocabulary/flashcards/decks/:deckId/cards',
  '/vocabulary/flashcards/decks/:deckId/cards/:cardId',
]);

function inferModuleFromPath(apiPath: string, method?: string): string {
  const p = apiPath.toLowerCase();
  const upperMethod = String(method || '').toUpperCase();
  if (p.startsWith('/auth')) return 'AUTH';
  if (p.startsWith('/roles')) return 'ROLES';
  if (p.startsWith('/permissions')) return 'PERMISSIONS';
  if (p.startsWith('/users')) return 'USERS';
  if (p.startsWith('/courses')) return 'COURSES';
  if (p.startsWith('/exams')) return 'EXAMS';
  if (p.startsWith('/progress')) return 'PROGRESS';
  if (p.startsWith('/notifications')) return 'NOTIFICATIONS';
  if (p.startsWith('/media')) return 'MEDIA';
  if (p.startsWith('/community')) return 'COMMUNITY';
  if (
    p.startsWith('/ai/admin') ||
    p.startsWith('/ai/models') ||
    p.startsWith('/ai/prompts') ||
    p === '/ai/generate'
  ) {
    return 'AI_MANAGEMENT';
  }
  if (p.startsWith('/ai')) return 'AI';
  if (
    p.startsWith('/practice/admin/listening') ||
    p.startsWith('/practice/listening') ||
    p.startsWith('/practice/dictation')
  ) {
    return 'PRACTICE_LISTENING';
  }
  if (p.startsWith('/practice/admin/reading') || p.startsWith('/practice/reading')) {
    return 'PRACTICE_READING';
  }
  if (p.startsWith('/practice/admin/speaking') || p.startsWith('/practice/speaking')) {
    return 'PRACTICE_SPEAKING';
  }
  if (p.startsWith('/practice/admin/writing') || p.startsWith('/practice/writing')) {
    return 'PRACTICE_WRITING';
  }
  if (p.startsWith('/practice/admin/grammar') || p.startsWith('/practice/grammar')) {
    return 'PRACTICE_GRAMMAR';
  }
  if (
    p.startsWith('/practice/admin/ipa') ||
    p.startsWith('/practice/ipa') ||
    p.startsWith('/practice/pronunciation')
  ) {
    return 'PRACTICE_IPA';
  }
  if (p.startsWith('/practice')) return 'PRACTICE';
  if (
    p.startsWith('/vocabulary/admin/ipa-symbols') ||
    p.startsWith('/vocabulary/ipa-symbols')
  ) {
    return 'PRACTICE_IPA';
  }
  if (
    p.startsWith('/vocabulary/admin/grammar-points') ||
    p.startsWith('/vocabulary/grammar-points')
  ) {
    return 'PRACTICE_GRAMMAR';
  }
  if (
    ['POST', 'PUT', 'DELETE'].includes(upperMethod) &&
    FLASHCARD_DECK_ADMIN_PATHS.has(apiPath)
  ) {
    return 'VOCABULARY_ADMIN';
  }
  if (
    p.startsWith('/vocabulary/admin') ||
    p.startsWith('/vocabulary/lexical-items') ||
    p.startsWith('/vocabulary/bulk-import') ||
    p.startsWith('/vocabulary/ingest') ||
    p.startsWith('/vocabulary/topics') ||
    p.startsWith('/vocabulary/contributions')
  ) {
    return 'VOCABULARY_ADMIN';
  }
  if (p.startsWith('/vocabulary')) return 'VOCABULARY';
  return 'GENERAL';
}

function formatRouteDisplayName(
  responseMessage: string | undefined,
  httpMethod: string,
  fullPath: string,
): string {
  if (typeof responseMessage === 'string' && responseMessage.trim()) {
    const cleaned = responseMessage.trim().replace(/\s+thành công$/i, '').trim();
    if (cleaned) return cleaned;
  }
  const actionLabel = METHOD_ACTION_LABELS[httpMethod] || httpMethod;
  return `${actionLabel} ${fullPath}`;
}

@Injectable()
export class GatewayRouteRegistryService {
  constructor(
    private readonly modulesContainer: ModulesContainer,
    private readonly metadataScanner: MetadataScanner,
    private readonly reflector: Reflector,
  ) {}

  getRegisteredRoutes(): DiscoveredGatewayRoute[] {
    const discovered = new Map<string, DiscoveredGatewayRoute>();

    for (const moduleRef of this.modulesContainer.values()) {
      for (const wrapper of moduleRef.controllers.values()) {
        const { instance, metatype } = wrapper;
        if (!instance || !metatype || metatype === GatewayRootController) {
          continue;
        }

        const prototype = Object.getPrototypeOf(instance) as object | null;
        if (!prototype) continue;

        const controllerPaths = toPathList(Reflect.getMetadata(PATH_METADATA, metatype));
        const methodNames = this.metadataScanner.getAllMethodNames(prototype);

        for (const methodName of methodNames) {
          const handler = (prototype as Record<string, unknown>)[methodName];
          if (typeof handler !== 'function') continue;

          const requestMethodMeta = Reflect.getMetadata(METHOD_METADATA, handler) as
            | RequestMethod
            | undefined;
          if (requestMethodMeta === undefined) continue;

          const httpMethod = REQUEST_METHOD_MAP[requestMethodMeta];
          if (!httpMethod) continue;

          const handlerPaths = toPathList(Reflect.getMetadata(PATH_METADATA, handler));
          const isPublic = Boolean(
            this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
              handler,
              metatype,
            ]),
          );
          const rawRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
            handler,
            metatype,
          ]);
          const requiredRoles = Array.isArray(rawRoles)
            ? rawRoles.map((role) => String(role).toUpperCase())
            : [];
          const responseMessage = this.reflector.get<string | undefined>(
            RESPONSE_MESSAGE_KEY,
            handler,
          );

          for (const ctrlPath of controllerPaths) {
            for (const subPath of handlerPaths) {
              const fullPath = normalizeRoutePath(ctrlPath, subPath);
              if (!fullPath || fullPath === '/') continue;

              const key = `${httpMethod}:${fullPath}`;
              if (discovered.has(key)) continue;

              const inferredModule = inferModuleFromPath(fullPath, httpMethod);
              const defaultName = formatRouteDisplayName(
                responseMessage,
                httpMethod,
                fullPath,
              );

              discovered.set(key, {
                method: httpMethod,
                api_path: fullPath,
                module: inferredModule,
                is_public: isPublic,
                required_roles: requiredRoles,
                default_name: defaultName,
                default_description: `Quyền truy cập endpoint [${httpMethod} ${fullPath}]`,
              });
            }
          }
        }
      }
    }

    return Array.from(discovered.values()).sort((a, b) =>
      `${a.module}:${a.api_path}:${a.method}`.localeCompare(
        `${b.module}:${b.api_path}:${b.method}`,
      ),
    );
  }
}
