"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logoutRequestSchema = exports.loginRequestSchema = exports.confirmRequestSchema = exports.updateUserRequestSchema = exports.registerRequestSchema = void 0;
const zod_1 = require("zod");
const auth_types_1 = require("./domain/auth.types");
exports.registerRequestSchema = zod_1.z.object({
    name: zod_1.z.string().trim().min(1),
    lastname: zod_1.z.string().trim().min(1),
    email: zod_1.z.string().trim().email(),
    password: zod_1.z.string().min(8),
    phone: zod_1.z.string().trim().min(1),
    address: zod_1.z.string().trim().min(1),
    role: zod_1.z.string().trim().optional(),
    branch: zod_1.z
        .string()
        .trim()
        .transform((value) => value.toUpperCase())
        .pipe(zod_1.z.nativeEnum(auth_types_1.UserBranchEnum))
        .optional(),
});
exports.updateUserRequestSchema = zod_1.z
    .object({
    name: zod_1.z.string().trim().min(1).optional(),
    lastname: zod_1.z.string().trim().min(1).optional(),
    phone: zod_1.z.string().trim().min(1).optional(),
    address: zod_1.z.string().trim().min(1).optional(),
    role: zod_1.z.string().trim().optional(),
    branch: zod_1.z
        .string()
        .trim()
        .transform((value) => value.toUpperCase())
        .pipe(zod_1.z.nativeEnum(auth_types_1.UserBranchEnum))
        .optional(),
})
    .refine((value) => value.name !== undefined ||
    value.lastname !== undefined ||
    value.phone !== undefined ||
    value.address !== undefined ||
    value.role !== undefined ||
    value.branch !== undefined, { message: 'At least one field is required to update user' });
exports.confirmRequestSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email(),
    code: zod_1.z.string().trim().min(1),
});
exports.loginRequestSchema = zod_1.z.object({
    email: zod_1.z.string().trim().email(),
    password: zod_1.z.string().min(1),
});
exports.logoutRequestSchema = zod_1.z.object({
    refreshToken: zod_1.z.string().trim().min(1),
});
