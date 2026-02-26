"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const crypto_1 = require("crypto");
const user_entity_1 = require("../domain/user.entity");
const auth_rules_1 = require("../domain/auth.rules");
class AuthService {
    constructor(authRepository) {
        this.authRepository = authRepository;
    }
    async register(dto, creatorRoleInput) {
        const now = new Date();
        const creatorRole = (0, auth_rules_1.mapUserRoleInput)(creatorRoleInput);
        const role = (0, auth_rules_1.mapUserRoleOrDefault)(dto.role, 'CUSTOMER');
        const branch = (0, auth_rules_1.mapUserBranchInput)(role, dto.branch);
        (0, auth_rules_1.assertCanCreateRole)(creatorRole, role);
        const user = new user_entity_1.UserEntity((0, crypto_1.randomUUID)(), dto.name, dto.lastname, dto.email, dto.phone, dto.address, role, branch, 'ACTIVE', now, now);
        return this.authRepository.create(user, dto.password);
    }
    async confirm(dto) {
        await this.authRepository.confirm(dto.email, dto.code);
    }
    async login(dto) {
        return this.authRepository.login(dto.email, dto.password);
    }
    async logout(dto) {
        await this.authRepository.logout(dto.refreshToken);
    }
    async updateUser(dto, actorRoleInput, accessToken) {
        const actorRole = (0, auth_rules_1.mapUserRoleInput)(actorRoleInput);
        const targetRole = (0, auth_rules_1.mapUserRoleOrDefault)(dto.role, 'CUSTOMER');
        const targetBranch = (0, auth_rules_1.mapUserBranchInput)(targetRole, dto.branch);
        if (dto.role) {
            (0, auth_rules_1.assertCanCreateRole)(actorRole, targetRole);
        }
        await this.authRepository.update(accessToken, {
            name: dto.name,
            lastname: dto.lastname,
            phone: dto.phone,
            address: dto.address,
            role: targetRole,
            branch: targetBranch,
        });
    }
}
exports.AuthService = AuthService;
