"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mapUserRoleInput = mapUserRoleInput;
exports.mapUserRoleOrDefault = mapUserRoleOrDefault;
exports.assertCanCreateRole = assertCanCreateRole;
exports.mapUserBranchInput = mapUserBranchInput;
const auth_types_1 = require("./auth.types");
const ROLE_MAP = {
    ADMIN: 'ADMIN',
    MANAGER: 'MANAGER',
    EMPLOYEE: 'EMPLOYEE',
    CUSTOMER: 'CUSTOMER',
};
const BRANCH_MAP = {
    ALL: auth_types_1.UserBranchEnum.ALL,
    NORTH: auth_types_1.UserBranchEnum.NORTH,
    SOUTH: auth_types_1.UserBranchEnum.SOUTH,
    EAST: auth_types_1.UserBranchEnum.EAST,
    WEST: auth_types_1.UserBranchEnum.WEST,
    CENTRAL: auth_types_1.UserBranchEnum.CENTRAL,
};
function mapUserRoleInput(input) {
    if (!input || !input.trim()) {
        throw new Error('Role is required');
    }
    const normalized = input.trim().toUpperCase();
    const role = ROLE_MAP[normalized];
    if (!role) {
        throw new Error('Invalid role. Allowed values: ADMIN, MANAGER, EMPLOYEE, CUSTOMER');
    }
    return role;
}
function mapUserRoleOrDefault(input, defaultRole = 'CUSTOMER') {
    if (!input || !input.trim()) {
        return defaultRole;
    }
    return mapUserRoleInput(input);
}
function assertCanCreateRole(creatorRole, targetRole) {
    if (targetRole === 'ADMIN' && creatorRole !== 'ADMIN') {
        throw new Error('Only ADMIN can create ADMIN');
    }
    if (targetRole === 'MANAGER' && creatorRole !== 'ADMIN') {
        throw new Error('Only ADMIN can create MANAGER');
    }
    if (targetRole === 'EMPLOYEE' && creatorRole !== 'MANAGER') {
        throw new Error('Only MANAGER can create EMPLOYEE');
    }
}
function mapUserBranchInput(role, input) {
    const rawBranch = input === null || input === void 0 ? void 0 : input.trim();
    const normalized = rawBranch === null || rawBranch === void 0 ? void 0 : rawBranch.toUpperCase();
    const branch = normalized ? BRANCH_MAP[normalized] : undefined;
    if (role === 'MANAGER' || role === 'EMPLOYEE') {
        if (!rawBranch) {
            throw new Error(`Branch is required for ${role}`);
        }
        if (!branch) {
            throw new Error('Invalid branch. Allowed values: ALL, NORTH, SOUTH, EAST, WEST, CENTRAL');
        }
        if (branch === auth_types_1.UserBranchEnum.ALL) {
            throw new Error(`${role} cannot use ALL branch`);
        }
        return branch;
    }
    if (!rawBranch) {
        return auth_types_1.UserBranchEnum.ALL;
    }
    if (!branch) {
        throw new Error('Invalid branch. Allowed values: ALL, NORTH, SOUTH, EAST, WEST, CENTRAL');
    }
    return branch;
}
