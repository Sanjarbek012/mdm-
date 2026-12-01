"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdatesService = void 0;
exports.isNewer = isNewer;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const fs_1 = require("fs");
const path_1 = require("path");
let UpdatesService = class UpdatesService {
    dir;
    constructor(config) {
        this.dir = (0, path_1.resolve)(config.get('UPDATES_DIR') || 'updates');
    }
    latest() {
        const file = (0, path_1.join)(this.dir, 'latest.json');
        if (!(0, fs_1.existsSync)(file))
            return null;
        try {
            return JSON.parse((0, fs_1.readFileSync)(file, 'utf8'));
        }
        catch {
            return null;
        }
    }
    installerPath() {
        const l = this.latest();
        if (!l?.installer)
            return null;
        const p = (0, path_1.join)(this.dir, l.installer);
        return (0, fs_1.existsSync)(p) ? p : null;
    }
};
exports.UpdatesService = UpdatesService;
exports.UpdatesService = UpdatesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], UpdatesService);
function isNewer(a, b) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
        const x = pa[i] ?? 0;
        const y = pb[i] ?? 0;
        if (x !== y)
            return x > y;
    }
    return false;
}
//# sourceMappingURL=updates.service.js.map