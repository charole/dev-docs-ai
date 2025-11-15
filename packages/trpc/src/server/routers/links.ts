import { z } from 'zod';

import { router, publicProcedure } from '../trpc';

/**
 * Link 스키마 정의
 */
export const linkSchema = z.object({
  id: z.number(),
  url: z.string().url(),
  title: z.string(),
  description: z.string(),
});

export const createLinkSchema = z.object({
  url: z.string().url(),
  title: z.string().min(1),
  description: z.string(),
});

export const updateLinkSchema = createLinkSchema.partial();

export type Link = z.infer<typeof linkSchema>;
export type CreateLinkInput = z.infer<typeof createLinkSchema>;
export type UpdateLinkInput = z.infer<typeof updateLinkSchema>;

/**
 * Links tRPC 라우터
 * NestJS LinksService와 연동됩니다
 */
export const createLinksRouter = (linksService: {
  findAll: () => Link[];
  findOne: (id: number) => Link | string;
  create: (input: CreateLinkInput) => string;
  update: (id: number, input: UpdateLinkInput) => string;
  remove: (id: number) => string;
}) => {
  return router({
    list: publicProcedure.query(() => {
      return linksService.findAll();
    }),

    getById: publicProcedure
      .input(z.object({ id: z.number() }))
      .query(({ input }) => {
        return linksService.findOne(input.id);
      }),

    create: publicProcedure.input(createLinkSchema).mutation(({ input }) => {
      return linksService.create(input);
    }),

    update: publicProcedure
      .input(z.object({ id: z.number(), data: updateLinkSchema }))
      .mutation(({ input }) => {
        return linksService.update(input.id, input.data);
      }),

    delete: publicProcedure
      .input(z.object({ id: z.number() }))
      .mutation(({ input }) => {
        return linksService.remove(input.id);
      }),
  });
};

export type LinksRouter = ReturnType<typeof createLinksRouter>;
