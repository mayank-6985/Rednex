import {
  type OrderStatus,
  PERMISSIONS,
  type Plant,
  type PlantScope,
  type QaStatus,
  type StageColorToken,
  SYSTEM_ROLE_KEYS,
} from '@sanolet/contracts';

export interface SeedRole {
  key: string;
  name: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}

export interface SeedStage {
  key: string;
  label: string;
  sequence: number;
  displayOrder: number;
  isParallel: boolean;
  parallelGroupId: string | null;
  isSequenceLocked: boolean;
  isSystem: boolean;
  isTerminal: boolean;
  isActive: boolean;
  showInSidebar: boolean;
  sidebarPath: string;
  requiredPermission: string;
  colorToken: StageColorToken;
  targetDays: number | null;
}

export interface SeedUser {
  name: string;
  email: string;
  password: string;
  roleKey: string;
  plantScope: PlantScope;
  status: 'active' | 'inactive';
  mustChangePassword: boolean;
}

export interface SeedOrder {
  orderNo: string;
  party: string;
  brand: string;
  plant: Plant;
  stageKey: string;
  status: OrderStatus;
  qaStatus: QaStatus;
  orderDate: Date;
  stageStartedAt: Date;
  stageCompletionDays: number | null;
}

export const SEED_ROLES: readonly SeedRole[] = [
  {
    key: SYSTEM_ROLE_KEYS.ADMIN,
    name: 'Admin',
    description: 'Full operational, process builder, and user management access.',
    isSystem: true,
    permissions: ['*'],
  },
  {
    key: SYSTEM_ROLE_KEYS.QA,
    name: 'QA',
    description: 'Quality Assurance overview and assigned process access.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.QC,
    name: 'QC',
    description: 'Quality Control testing and assigned process access.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DESIGNER,
    name: 'Designer',
    description: 'Artwork preparation and assigned process tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PPMC,
    name: 'PPMC',
    description: 'Primary Production Planning & Material Control.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PRODUCTION,
    name: 'Production',
    description: 'Manufacturing floor execution and daily reporting.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
      PERMISSIONS.DAILY_REPORTS_READ,
      PERMISSIONS.DAILY_REPORTS_CREATE,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PACKING,
    name: 'Packing',
    description: 'Secondary packing and labelling operations.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DISPATCH,
    name: 'Dispatch',
    description: 'Finished goods clearance and dispatch logistics.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.PURCHASE,
    name: 'Purchase',
    description: 'Packaging material procurement and vendor tracking.',
    isSystem: true,
    permissions: [
      PERMISSIONS.DASHBOARD_READ,
      PERMISSIONS.WORKFLOW_READ,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.PRODUCT_MASTER_READ,
    ],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QA,
    name: 'Daily Reporter (QA)',
    description: 'Scoped strictly to QA daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QC,
    name: 'Daily Reporter (QC)',
    description: 'Scoped strictly to QC daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
  {
    key: SYSTEM_ROLE_KEYS.DAILY_REPORTER_PRODUCTION,
    name: 'Daily Reporter (Production)',
    description: 'Scoped strictly to Production daily reporting.',
    isSystem: true,
    permissions: [PERMISSIONS.DAILY_REPORTS_READ, PERMISSIONS.DAILY_REPORTS_CREATE],
  },
];

export const SEED_STAGES: readonly SeedStage[] = [];

export const SEED_USERS: readonly SeedUser[] = [
  {
    name: 'Arvind Deshmukh',
    email: 'admin@sanolet.com',
    password: 'AdminPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.ADMIN,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya.nair@sanolet.com',
    password: 'QaPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QA,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Rajesh Mehta',
    email: 'rajesh.mehta@sanolet.com',
    password: 'QcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.QC,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Neha Kulkarni',
    email: 'neha.kulkarni@sanolet.com',
    password: 'DesignPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DESIGNER,
    plantScope: 'All',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Vikram Shah',
    email: 'vikram.shah@sanolet.com',
    password: 'PpmcPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PPMC,
    plantScope: 'Beta',
    status: 'active',
    mustChangePassword: false,
  },
  {
    name: 'Meera Verma',
    email: 'meera.verma@sanolet.com',
    password: 'PurPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.PURCHASE,
    plantScope: 'General',
    status: 'inactive',
    mustChangePassword: false,
  },
  {
    name: 'Anjali Rao',
    email: 'anjali.rao@sanolet.com',
    password: 'DailyPassword1!',
    roleKey: SYSTEM_ROLE_KEYS.DAILY_REPORTER_QA,
    plantScope: 'General',
    status: 'active',
    mustChangePassword: false,
  },
];

export const SEED_ORDERS: readonly SeedOrder[] = [];

export const SEED_PACKINGS = [
  {
    idNo: 'SNL_2A_044',
    packingType: 'Alu-Alu',
    packSizeMm: '136 X 80',
    printedFoilSizeMm: '175',
    baseFoilSizeMm: '175',
    printedFoilPerKg: '9.85',
    baseFoilPerKg: '29.4',
  },
  {
    idNo: 'HC BLISS SNL 022',
    packingType: 'Alu-PVC',
    packSizeMm: '81 X 80 MM',
    printedFoilSizeMm: '120',
    baseFoilSizeMm: '124',
    printedFoilPerKg: '11.20',
    baseFoilPerKg: '22.5',
  },
  {
    idNo: 'HC TR SNL D11',
    packingType: 'Alu-Alu',
    packSizeMm: '120 X 70 MM',
    printedFoilSizeMm: '155',
    baseFoilSizeMm: '155',
    printedFoilPerKg: '10.10',
    baseFoilPerKg: '26.8',
  },
  {
    idNo: 'SNL_BL_018',
    packingType: 'Blister',
    packSizeMm: '95 X 65 MM',
    printedFoilSizeMm: '130',
    baseFoilSizeMm: '134',
    printedFoilPerKg: '12.40',
    baseFoilPerKg: '18.9',
  },
] as const;

export const SEED_TABLET_SHAPES = [
  { idNo: 'SHAPE_001', shape: 'Round Biconvex', size: '8.0 MM' },
  { idNo: 'SHAPE_002', shape: 'Oblong Caplet', size: '16.5 X 7.2 MM' },
  { idNo: 'SHAPE_003', shape: 'Oval Coated', size: '12.0 X 6.5 MM' },
  { idNo: 'SHAPE_004', shape: 'Round Flat Bevelled', size: '10.5 MM' },
] as const;

export const SEED_MANUFACTURERS = [
  {
    name: 'WELLONA (GUJ/DRUGS/G/28A/7512-A) (G/28A/7512-A)',
    licenceNo: 'GUJ/DRUGS/G/28A/7512-A',
    neutralCode: 'G/28A/7512-A',
  },
  {
    name: 'WELLONA (GUJ/DRUGS/G/25A/6144-A) (G/25A/6144-A)',
    licenceNo: 'GUJ/DRUGS/G/25A/6144-A',
    neutralCode: 'G/25A/6144-A',
  },
  {
    name: 'SANOLET (GUJ/DRUGS/G/25/2688) (G/25/2688)',
    licenceNo: 'GUJ/DRUGS/G/25/2688',
    neutralCode: 'G/25/2688',
  },
  {
    name: 'SANOLET (GUJ/DRUGS/G/28/1888) (G/28/1888)',
    licenceNo: 'GUJ/DRUGS/G/28/1888',
    neutralCode: 'G/28/1888',
  },
] as const;
