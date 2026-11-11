// TransitOps Database and Business Logic Layer
// Local-first store with optional Supabase sync

const DB_KEY = "transitops_db_state";
const SUPABASE_URL = window.SUPABASE_URL || "";
const SUPABASE_ANON_KEY = window.SUPABASE_ANON_KEY || "";

const DEFAULT_STATE = {
  users: [
    {
      id: "u1",
      name: "Fleet Manager",
      email: "manager@transitops.com",
      password: "password123",
      role: "fleet_manager",
    },
    {
      id: "u2",
      name: "Alex Dispatcher",
      email: "driver@transitops.com",
      password: "password123",
      role: "driver",
    },
    {
      id: "u3",
      name: "Safety Officer",
      email: "safety@transitops.com",
      password: "password123",
      role: "safety_officer",
    },
    {
      id: "u4",
      name: "Financial Analyst",
      email: "finance@transitops.com",
      password: "password123",
      role: "financial_analyst",
    },
  ],
  vehicles: [
    {
      id: "TRK-01",
      name: "Volvo FH16 Heavy",
      type: "Truck",
      max_load: 12000,
      odometer: 150000,
      acquisition_cost: 135000,
      status: "Available",
      documents: ["registration_2026.pdf", "insurance_policy.pdf"],
    },
    {
      id: "VAN-02",
      name: "Ford Transit Cargo",
      type: "Van",
      max_load: 1800,
      odometer: 85000,
      acquisition_cost: 45000,
      status: "Available",
      documents: ["insurance_policy.pdf"],
    },
    {
      id: "SED-03",
      name: "Tesla Model Y Fleet",
      type: "Sedan",
      max_load: 450,
      odometer: 32000,
      acquisition_cost: 52000,
      status: "Available",
      documents: [],
    },
    {
      id: "TRK-04",
      name: "Kenworth T680 Semi",
      type: "Semi",
      max_load: 18000,
      odometer: 310000,
      acquisition_cost: 165000,
      status: "Retired",
      documents: [],
    },
  ],
  drivers: [
    {
      id: "DL-98721",
      name: "John Doe",
      license_category: "Class A CDL",
      license_expiry: "2027-12-15",
      contact: "+1 (555) 234-5678",
      safety_score: 95,
      status: "Available",
      documents: ["john_license.jpg"],
    },
    {
      id: "DL-44321",
      name: "Sarah Smith",
      license_category: "Class B CDL",
      license_expiry: "2026-09-20",
      contact: "+1 (555) 876-5432",
      safety_score: 88,
      status: "Available",
      documents: [],
    },
    {
      id: "DL-11002",
      name: "Mike Johnson",
      license_category: "Class C Standard",
      license_expiry: "2025-05-10",
      contact: "+1 (555) 345-6789",
      safety_score: 72,
      status: "Available",
      documents: [],
    },
    {
      id: "DL-55443",
      name: "Robert Miller",
      license_category: "Class A CDL",
      license_expiry: "2028-01-30",
      contact: "+1 (555) 901-2345",
      safety_score: 45,
      status: "Suspended",
      documents: [],
    },
  ],
  trips: [
    {
      id: "TRIP-101",
      source: "Chicago Depot",
      destination: "Detroit Hub",
      vehicle_id: "VAN-02",
      driver_id: "DL-44321",
      cargo_weight: 1200,
      planned_distance: 450,
      status: "Completed",
      start_date: "2026-07-01",
      end_date: "2026-07-02",
      final_odometer: 85450,
      fuel_consumed_liters: 75,
      revenue: 1125,
    },
    {
      id: "TRIP-102",
      source: "Chicago Depot",
      destination: "Milwaukee Sort",
      vehicle_id: "TRK-01",
      driver_id: "DL-98721",
      cargo_weight: 9500,
      planned_distance: 150,
      status: "Draft",
      start_date: "2026-07-10",
      end_date: "",
      final_odometer: 0,
      fuel_consumed_liters: 0,
      revenue: 375,
    },
  ],
  maintenance: [
    {
      id: "MNT-201",
      vehicle_id: "SED-03",
      description: "Battery coolant service & tire rotation",
      cost: 650,
      date: "2026-06-15",
      status: "Closed",
    },
  ],
  expenses: [
    {
      id: "EXP-301",
      vehicle_id: "VAN-02",
      trip_id: "TRIP-101",
      type: "Fuel",
      amount: 150,
      liters: 75,
      date: "2026-07-02",
      notes: "Fuel fillup during Trip-101",
    },
    {
      id: "EXP-302",
      vehicle_id: "SED-03",
      trip_id: "",
      type: "Maintenance",
      amount: 650,
      liters: 0,
      date: "2026-06-15",
      notes: "Linked to MNT-201 service",
    },
    {
      id: "EXP-303",
      vehicle_id: "VAN-02",
      trip_id: "TRIP-101",
      type: "Toll",
      amount: 35,
      liters: 0,
      date: "2026-07-01",
      notes: "I-94 Expressway Tolls",
    },
  ],
};

function cloneState(state) {
  return JSON.parse(JSON.stringify(state));
}

function loadDB() {
  const data = localStorage.getItem(DB_KEY);
  if (!data) return cloneState(DEFAULT_STATE);
  try {
    return JSON.parse(data);
  } catch {
    return cloneState(DEFAULT_STATE);
  }
}

function saveDB(state) {
  localStorage.setItem(DB_KEY, JSON.stringify(state));
}

let db = loadDB();

function normalizeTextArray(value) {
  return Array.isArray(value) ? value : [];
}

function generateId(prefix) {
  return `${prefix}-${Math.floor(1000 + Math.random() * 9000)}`;
}

function getSupabaseClient() {
  if (!window.supabase || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  return window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
}

const supabaseClient = getSupabaseClient();

function deriveDisplayName(email) {
  const base = String(email || "user")
    .split("@")[0]
    .replace(/[._-]+/g, " ")
    .trim();
  return base
    ? base
        .split(/\s+/)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    : "TransitOps User";
}

function getLocalUserByEmail(email) {
  return (
    db.users.find(
      (user) => user.email.toLowerCase() === String(email).toLowerCase(),
    ) || null
  );
}

async function fetchProfileForUser(user) {
  if (!supabaseClient || !user) return null;
  const { data, error } = await supabaseClient
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { id: data.id, name: data.full_name, email: user.email, role: data.role }
    : null;
}

async function upsertProfileForUser(user, role, fullName) {
  if (!supabaseClient || !user) return;
  const { error } = await supabaseClient.from("profiles").upsert(
    {
      id: user.id,
      full_name: fullName || deriveDisplayName(user.email),
      role: role || "fleet_manager",
    },
    { onConflict: "id" },
  );
  if (error) throw error;
}

async function loadSupabaseSnapshot() {
  if (!supabaseClient) return null;
  const [vehicles, drivers, trips, maintenance, expenses, profiles] =
    await Promise.all([
      supabaseClient
        .from("vehicles")
        .select(
          "id,name,type,max_load,odometer,acquisition_cost,status,region,documents",
        ),
      supabaseClient
        .from("drivers")
        .select(
          "id,name,license_category,license_expiry,contact,safety_score,status,documents",
        ),
      supabaseClient
        .from("trips")
        .select(
          "id,trip_code,source,destination,vehicle_id,driver_id,cargo_weight,planned_distance,status,start_date,end_date,final_odometer,fuel_consumed_liters,revenue",
        ),
      supabaseClient
        .from("maintenance_logs")
        .select("id,log_code,vehicle_id,description,cost,service_date,status"),
      supabaseClient
        .from("expenses")
        .select(
          "id,expense_code,vehicle_id,trip_id,type,amount,liters,record_date,notes",
        ),
      supabaseClient.from("profiles").select("id,full_name,role"),
    ]);

  const firstError = [
    vehicles.error,
    drivers.error,
    trips.error,
    maintenance.error,
    expenses.error,
    profiles.error,
  ].find(Boolean);
  if (firstError) throw firstError;

  return {
    users: (profiles.data || []).map((profile) => ({
      id: profile.id,
      name: profile.full_name,
      email: "",
      role: profile.role,
    })),
    vehicles: (vehicles.data || []).map((vehicle) => ({
      id: vehicle.id,
      name: vehicle.name,
      type: vehicle.type,
      max_load: Number(vehicle.max_load),
      odometer: Number(vehicle.odometer),
      acquisition_cost: Number(vehicle.acquisition_cost),
      status: vehicle.status,
      documents: normalizeTextArray(vehicle.documents),
    })),
    drivers: (drivers.data || []).map((driver) => ({
      id: driver.id,
      name: driver.name,
      license_category: driver.license_category,
      license_expiry: driver.license_expiry,
      contact: driver.contact,
      safety_score: Number(driver.safety_score),
      status: driver.status,
      documents: normalizeTextArray(driver.documents),
    })),
    trips: (trips.data || []).map((trip) => ({
      id: trip.trip_code || trip.id,
      source: trip.source,
      destination: trip.destination,
      vehicle_id: trip.vehicle_id,
      driver_id: trip.driver_id,
      cargo_weight: Number(trip.cargo_weight),
      planned_distance: Number(trip.planned_distance),
      status: trip.status,
      start_date: trip.start_date || "",
      end_date: trip.end_date || "",
      final_odometer: Number(trip.final_odometer || 0),
      fuel_consumed_liters: Number(trip.fuel_consumed_liters || 0),
      revenue: Number(trip.revenue || 0),
    })),
    maintenance: (maintenance.data || []).map((log) => ({
      id: log.log_code || log.id,
      vehicle_id: log.vehicle_id,
      description: log.description,
      cost: Number(log.cost),
      date: log.service_date || log.date,
      status: log.status,
    })),
    expenses: (expenses.data || []).map((expense) => ({
      id: expense.expense_code || expense.id,
      vehicle_id: expense.vehicle_id,
      trip_id: expense.trip_id || "",
      type: expense.type,
      amount: Number(expense.amount),
      liters: Number(expense.liters || 0),
      date: expense.record_date || expense.date,
      notes: expense.notes || "",
    })),
  };
}

async function syncStateToSupabase(state) {
  if (!supabaseClient) return;
  await Promise.all([
    ...state.vehicles.map((vehicle) =>
      supabaseClient.from("vehicles").upsert(
        {
          id: vehicle.id,
          name: vehicle.name,
          type: vehicle.type,
          max_load: Number(vehicle.max_load),
          odometer: Number(vehicle.odometer),
          acquisition_cost: Number(vehicle.acquisition_cost),
          status: vehicle.status,
          documents: vehicle.documents || [],
        },
        { onConflict: "id" },
      ),
    ),
    ...state.drivers.map((driver) =>
      supabaseClient.from("drivers").upsert(
        {
          id: driver.id,
          name: driver.name,
          license_category: driver.license_category,
          license_expiry: driver.license_expiry,
          contact: driver.contact,
          safety_score: Number(driver.safety_score),
          status: driver.status,
          documents: driver.documents || [],
        },
        { onConflict: "id" },
      ),
    ),
    ...state.trips.map((trip) =>
      supabaseClient.from("trips").upsert(
        {
          trip_code: trip.id,
          source: trip.source,
          destination: trip.destination,
          vehicle_id: trip.vehicle_id,
          driver_id: trip.driver_id,
          cargo_weight: Number(trip.cargo_weight),
          planned_distance: Number(trip.planned_distance),
          status: trip.status,
          start_date: trip.start_date || null,
          end_date: trip.end_date || null,
          final_odometer: Number(trip.final_odometer || 0),
          fuel_consumed_liters: Number(trip.fuel_consumed_liters || 0),
          revenue: Number(trip.revenue || 0),
        },
        { onConflict: "trip_code" },
      ),
    ),
    ...state.maintenance.map((log) =>
      supabaseClient.from("maintenance_logs").upsert(
        {
          log_code: log.id,
          vehicle_id: log.vehicle_id,
          description: log.description,
          cost: Number(log.cost),
          service_date: log.date,
          status: log.status,
        },
        { onConflict: "log_code" },
      ),
    ),
    ...state.expenses.map((expense) =>
      supabaseClient.from("expenses").upsert(
        {
          expense_code: expense.id,
          vehicle_id: expense.vehicle_id,
          trip_id: expense.trip_id || null,
          type: expense.type,
          amount: Number(expense.amount),
          liters: Number(expense.liters || 0),
          record_date: expense.date,
          notes: expense.notes || "",
        },
        { onConflict: "expense_code" },
      ),
    ),
  ]);
}

let hydrateResolve;
const ready = new Promise((resolve) => {
  hydrateResolve = resolve;
});

async function hydrateDatabase() {
  if (!supabaseClient) {
    saveDB(db);
    hydrateResolve(db);
    return;
  }

  try {
    const snapshot = await loadSupabaseSnapshot();
    if (snapshot) {
      db = snapshot;
      saveDB(db);
    } else {
      saveDB(db);
      await syncStateToSupabase(cloneState(db));
    }
  } catch (error) {
    console.warn("Supabase hydration failed, using local data:", error);
    saveDB(db);
  } finally {
    hydrateResolve(db);
  }
}

hydrateDatabase();

function persist() {
  saveDB(db);
  if (supabaseClient) {
    syncStateToSupabase(cloneState(db)).catch((error) =>
      console.warn("Supabase sync failed:", error),
    );
  }
}

const DB = {
  ready,
  isSupabaseEnabled: () => Boolean(supabaseClient),

  reset() {
    db = cloneState(DEFAULT_STATE);
    persist();
    return db;
  },

  async login(email, password) {
    if (supabaseClient) {
      const localUser = getLocalUserByEmail(email);
      try {
        const { data, error } = await supabaseClient.auth.signInWithPassword({
          email,
          password,
        });
        if (error) throw error;
        const profile = await fetchProfileForUser(data.user);
        return (
          profile || {
            id: data.user.id,
            name:
              data.user.user_metadata?.full_name ||
              localUser?.name ||
              deriveDisplayName(data.user.email),
            email: data.user.email,
            role:
              data.user.user_metadata?.role ||
              localUser?.role ||
              "fleet_manager",
          }
        );
      } catch (error) {
        if (localUser && localUser.password === password) {
          return {
            id: localUser.id,
            name: localUser.name,
            email: localUser.email,
            role: localUser.role,
          };
        }
        if (localUser && localUser.password !== password) {
          throw new Error("Invalid email or password.");
        }

        const displayName = deriveDisplayName(email);
        const defaultRole = "fleet_manager";
        const { data: signUpData, error: signUpError } =
          await supabaseClient.auth.signUp({
            email,
            password,
            options: { data: { full_name: displayName, role: defaultRole } },
          });
        if (signUpError) throw signUpError;
        if (signUpData?.user) {
          await upsertProfileForUser(signUpData.user, defaultRole, displayName);
          return {
            id: signUpData.user.id,
            name: displayName,
            email: signUpData.user.email,
            role: defaultRole,
          };
        }
        throw error;
      }
    }

    let user = db.users.find(
      (u) =>
        u.email.toLowerCase() === String(email).toLowerCase() &&
        u.password === password,
    );
    if (!user) {
      user = {
        id: `u-${Date.now()}`,
        name: deriveDisplayName(email),
        email,
        password,
        role: "fleet_manager",
      };
      db.users.push(user);
      persist();
    }
    return { id: user.id, name: user.name, email: user.email, role: user.role };
  },

  async getSessionUser() {
    if (!supabaseClient) return null;
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (!data.session?.user) return null;
    const profile = await fetchProfileForUser(data.session.user);
    return (
      profile || {
        id: data.session.user.id,
        name:
          data.session.user.user_metadata?.full_name || data.session.user.email,
        email: data.session.user.email,
        role: data.session.user.user_metadata?.role || "fleet_manager",
      }
    );
  },

  async logout() {
    if (!supabaseClient) return;
    const { error } = await supabaseClient.auth.signOut();
    if (error) throw error;
  },

  getVehicles() {
    return db.vehicles;
  },
  getDrivers() {
    return db.drivers;
  },
  getTrips() {
    return db.trips;
  },
  getMaintenanceLogs() {
    return db.maintenance;
  },
  getFuelExpenses() {
    return db.expenses;
  },

  addVehicle(vehicle) {
    if (
      db.vehicles.some((v) => v.id.toUpperCase() === vehicle.id.toUpperCase())
    ) {
      throw new Error(
        `Vehicle with registration number ${vehicle.id} already exists.`,
      );
    }
    const newVehicle = {
      id: vehicle.id.toUpperCase().trim(),
      name: vehicle.name.trim(),
      type: vehicle.type,
      max_load: Number(vehicle.max_load),
      odometer: Number(vehicle.odometer),
      acquisition_cost: Number(vehicle.acquisition_cost),
      status: vehicle.status || "Available",
      documents: vehicle.documents || [],
    };
    db.vehicles.push(newVehicle);
    persist();
    return newVehicle;
  },

  updateVehicle(id, updatedFields) {
    const idx = db.vehicles.findIndex((v) => v.id === id);
    if (idx === -1) throw new Error("Vehicle not found.");
    db.vehicles[idx] = {
      ...db.vehicles[idx],
      name:
        updatedFields.name !== undefined
          ? updatedFields.name.trim()
          : db.vehicles[idx].name,
      type:
        updatedFields.type !== undefined
          ? updatedFields.type
          : db.vehicles[idx].type,
      max_load:
        updatedFields.max_load !== undefined
          ? Number(updatedFields.max_load)
          : db.vehicles[idx].max_load,
      odometer:
        updatedFields.odometer !== undefined
          ? Number(updatedFields.odometer)
          : db.vehicles[idx].odometer,
      acquisition_cost:
        updatedFields.acquisition_cost !== undefined
          ? Number(updatedFields.acquisition_cost)
          : db.vehicles[idx].acquisition_cost,
      status:
        updatedFields.status !== undefined
          ? updatedFields.status
          : db.vehicles[idx].status,
      documents:
        updatedFields.documents !== undefined
          ? updatedFields.documents
          : db.vehicles[idx].documents,
    };
    persist();
    return db.vehicles[idx];
  },

  deleteVehicle(id) {
    if (
      db.trips.some((t) => t.vehicle_id === id && t.status === "Dispatched")
    ) {
      throw new Error("Cannot delete a vehicle currently on an active trip.");
    }
    db.vehicles = db.vehicles.filter((v) => v.id !== id);
    persist();
  },

  addDriver(driver) {
    if (
      db.drivers.some((d) => d.id.toUpperCase() === driver.id.toUpperCase())
    ) {
      throw new Error(
        `Driver with license number ${driver.id} already exists.`,
      );
    }
    const newDriver = {
      id: driver.id.toUpperCase().trim(),
      name: driver.name.trim(),
      license_category: driver.license_category,
      license_expiry: driver.license_expiry,
      contact: driver.contact.trim(),
      safety_score: Number(driver.safety_score) || 100,
      status: driver.status || "Available",
      documents: driver.documents || [],
    };
    db.drivers.push(newDriver);
    persist();
    return newDriver;
  },

  updateDriver(id, updatedFields) {
    const idx = db.drivers.findIndex((d) => d.id === id);
    if (idx === -1) throw new Error("Driver not found.");
    db.drivers[idx] = {
      ...db.drivers[idx],
      name:
        updatedFields.name !== undefined
          ? updatedFields.name.trim()
          : db.drivers[idx].name,
      license_category:
        updatedFields.license_category !== undefined
          ? updatedFields.license_category
          : db.drivers[idx].license_category,
      license_expiry:
        updatedFields.license_expiry !== undefined
          ? updatedFields.license_expiry
          : db.drivers[idx].license_expiry,
      contact:
        updatedFields.contact !== undefined
          ? updatedFields.contact.trim()
          : db.drivers[idx].contact,
      safety_score:
        updatedFields.safety_score !== undefined
          ? Number(updatedFields.safety_score)
          : db.drivers[idx].safety_score,
      status:
        updatedFields.status !== undefined
          ? updatedFields.status
          : db.drivers[idx].status,
      documents:
        updatedFields.documents !== undefined
          ? updatedFields.documents
          : db.drivers[idx].documents,
    };
    persist();
    return db.drivers[idx];
  },

  deleteDriver(id) {
    if (db.trips.some((t) => t.driver_id === id && t.status === "Dispatched")) {
      throw new Error("Cannot delete a driver currently on an active trip.");
    }
    db.drivers = db.drivers.filter((d) => d.id !== id);
    persist();
  },

  addTrip(trip) {
    const vehicle = db.vehicles.find((v) => v.id === trip.vehicle_id);
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (!vehicle) throw new Error("Selected vehicle does not exist.");
    if (!driver) throw new Error("Selected driver does not exist.");
    if (vehicle.status === "Retired" || vehicle.status === "In Shop")
      throw new Error(
        `Vehicle status is '${vehicle.status}'. It cannot be assigned to a trip.`,
      );
    if (vehicle.status === "On Trip")
      throw new Error("Selected vehicle is already On Trip.");
    if (driver.status === "On Trip")
      throw new Error("Selected driver is already On Trip.");
    if (driver.status === "Suspended")
      throw new Error("Cannot assign driver: Driver status is Suspended.");
    if (driver.license_expiry < new Date().toISOString().split("T")[0])
      throw new Error("Cannot assign driver: License has expired.");
    if (Number(trip.cargo_weight) > vehicle.max_load)
      throw new Error(
        `Cargo Weight (${trip.cargo_weight} kg) exceeds vehicle's maximum load capacity (${vehicle.max_load} kg).`,
      );

    const newTrip = {
      id: generateId("TRIP"),
      source: trip.source.trim(),
      destination: trip.destination.trim(),
      vehicle_id: trip.vehicle_id,
      driver_id: trip.driver_id,
      cargo_weight: Number(trip.cargo_weight),
      planned_distance: Number(trip.planned_distance),
      status: "Draft",
      start_date: "",
      end_date: "",
      final_odometer: 0,
      fuel_consumed_liters: 0,
      revenue:
        Number(trip.revenue) || Math.round(Number(trip.planned_distance) * 2.5),
    };
    db.trips.push(newTrip);
    persist();
    return newTrip;
  },

  dispatchTrip(id) {
    const trip = db.trips.find((t) => t.id === id);
    if (!trip) throw new Error("Trip not found.");
    if (trip.status !== "Draft")
      throw new Error("Only Draft trips can be dispatched.");
    const vehicle = db.vehicles.find((v) => v.id === trip.vehicle_id);
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (!vehicle || !driver)
      throw new Error("Assigned vehicle or driver is missing.");
    if (
      vehicle.status === "On Trip" ||
      vehicle.status === "In Shop" ||
      vehicle.status === "Retired"
    )
      throw new Error("Vehicle is no longer available for dispatch.");
    if (driver.status === "On Trip" || driver.status === "Suspended")
      throw new Error("Driver is no longer available for dispatch.");
    if (driver.license_expiry < new Date().toISOString().split("T")[0])
      throw new Error("Driver's license is expired.");

    trip.status = "Dispatched";
    trip.start_date = new Date().toISOString().split("T")[0];
    vehicle.status = "On Trip";
    driver.status = "On Trip";
    persist();
    return trip;
  },

  completeTrip(id, finalOdometer, fuelConsumedLiters) {
    const trip = db.trips.find((t) => t.id === id);
    if (!trip) throw new Error("Trip not found.");
    if (trip.status !== "Dispatched")
      throw new Error("Only Dispatched trips can be completed.");
    const vehicle = db.vehicles.find((v) => v.id === trip.vehicle_id);
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (!vehicle || !driver) throw new Error("Vehicle or driver not found.");
    if (Number(finalOdometer) <= vehicle.odometer)
      throw new Error(
        `Final odometer (${finalOdometer} km) must be greater than current vehicle odometer (${vehicle.odometer} km).`,
      );

    const actualDistance = Number(finalOdometer) - vehicle.odometer;
    trip.status = "Completed";
    trip.end_date = new Date().toISOString().split("T")[0];
    trip.final_odometer = Number(finalOdometer);
    trip.fuel_consumed_liters = Number(fuelConsumedLiters);
    vehicle.odometer = Number(finalOdometer);
    vehicle.status = "Available";
    driver.status = "Available";

    if (Number(fuelConsumedLiters) > 0) {
      this.addFuelExpense({
        vehicle_id: vehicle.id,
        trip_id: trip.id,
        type: "Fuel",
        amount: Math.round(Number(fuelConsumedLiters) * 1.85),
        liters: Number(fuelConsumedLiters),
        date: trip.end_date,
        notes: `Auto-logged: Completed trip ${trip.id} (${actualDistance} km run).`,
      });
    }

    persist();
    return trip;
  },

  cancelTrip(id) {
    const trip = db.trips.find((t) => t.id === id);
    if (!trip) throw new Error("Trip not found.");
    if (trip.status !== "Draft" && trip.status !== "Dispatched")
      throw new Error("Only Draft or Dispatched trips can be cancelled.");
    const vehicle = db.vehicles.find((v) => v.id === trip.vehicle_id);
    const driver = db.drivers.find((d) => d.id === trip.driver_id);
    if (trip.status === "Dispatched") {
      if (vehicle) vehicle.status = "Available";
      if (driver) driver.status = "Available";
    }
    trip.status = "Cancelled";
    persist();
    return trip;
  },

  addMaintenanceLog(log) {
    const vehicle = db.vehicles.find((v) => v.id === log.vehicle_id);
    if (!vehicle) throw new Error("Vehicle not found.");
    if (vehicle.status === "Retired")
      throw new Error("Cannot maintain a retired vehicle.");
    if (vehicle.status === "On Trip")
      throw new Error(
        "Cannot send a vehicle to maintenance while it is on a trip.",
      );

    const newLog = {
      id: generateId("MNT"),
      vehicle_id: log.vehicle_id,
      description: log.description.trim(),
      cost: Number(log.cost),
      date: log.date || new Date().toISOString().split("T")[0],
      status: "Open",
    };
    db.maintenance.push(newLog);
    vehicle.status = "In Shop";
    this.addFuelExpense({
      vehicle_id: log.vehicle_id,
      trip_id: "",
      type: "Maintenance",
      amount: Number(log.cost),
      liters: 0,
      date: newLog.date,
      notes: `Linked to maintenance ${newLog.id}: ${log.description}`,
    });
    persist();
    return newLog;
  },

  closeMaintenanceLog(id) {
    const log = db.maintenance.find((m) => m.id === id);
    if (!log) throw new Error("Maintenance record not found.");
    if (log.status !== "Open")
      throw new Error("Maintenance is already closed.");
    log.status = "Closed";
    const vehicle = db.vehicles.find((v) => v.id === log.vehicle_id);
    if (vehicle && vehicle.status !== "Retired") vehicle.status = "Available";
    persist();
    return log;
  },

  addFuelExpense(expense) {
    const vehicle = db.vehicles.find((v) => v.id === expense.vehicle_id);
    if (!vehicle) throw new Error("Vehicle not found.");
    const newExpense = {
      id: generateId("EXP"),
      vehicle_id: expense.vehicle_id,
      trip_id: expense.trip_id || "",
      type: expense.type,
      amount: Number(expense.amount),
      liters: expense.type === "Fuel" ? Number(expense.liters) : 0,
      date: expense.date || new Date().toISOString().split("T")[0],
      notes: expense.notes ? expense.notes.trim() : "",
    };
    db.expenses.push(newExpense);
    persist();
    return newExpense;
  },

  deleteFuelExpense(id) {
    db.expenses = db.expenses.filter((expense) => expense.id !== id);
    persist();
  },

  getVehicleTotalCost(vehicleId) {
    return db.expenses
      .filter((expense) => expense.vehicle_id === vehicleId)
      .reduce((sum, expense) => sum + expense.amount, 0);
  },

  getVehicleFuelEfficiency(vehicleId) {
    const completedTrips = db.trips.filter(
      (trip) => trip.vehicle_id === vehicleId && trip.status === "Completed",
    );
    let totalDistance = 0;
    let totalFuel = 0;
    completedTrips.forEach((trip) => {
      totalDistance += trip.planned_distance;
      totalFuel += trip.fuel_consumed_liters;
    });
    if (totalFuel === 0) return 0;
    return (totalDistance / totalFuel).toFixed(2);
  },

  getVehicleROI(vehicleId) {
    const vehicle = db.vehicles.find((v) => v.id === vehicleId);
    if (!vehicle || vehicle.acquisition_cost === 0) return 0;
    const completedTrips = db.trips.filter(
      (trip) => trip.vehicle_id === vehicleId && trip.status === "Completed",
    );
    const totalRevenue = completedTrips.reduce(
      (sum, trip) => sum + (trip.revenue || 0),
      0,
    );
    const totalExpenses = this.getVehicleTotalCost(vehicleId);
    return (
      ((totalRevenue - totalExpenses) / vehicle.acquisition_cost) *
      100
    ).toFixed(1);
  },

  getFleetKPIs() {
    const activeVehicles = db.vehicles.filter(
      (vehicle) => vehicle.status === "On Trip",
    ).length;
    const availableVehicles = db.vehicles.filter(
      (vehicle) => vehicle.status === "Available",
    ).length;
    const inShopVehicles = db.vehicles.filter(
      (vehicle) => vehicle.status === "In Shop",
    ).length;
    const retiredVehicles = db.vehicles.filter(
      (vehicle) => vehicle.status === "Retired",
    ).length;
    const activeTrips = db.trips.filter(
      (trip) => trip.status === "Dispatched",
    ).length;
    const pendingTrips = db.trips.filter(
      (trip) => trip.status === "Draft",
    ).length;
    const driversOnDuty = db.drivers.filter(
      (driver) => driver.status === "Available" || driver.status === "On Trip",
    ).length;
    const nonRetiredCount = db.vehicles.filter(
      (vehicle) => vehicle.status !== "Retired",
    ).length;
    const fleetUtilization =
      nonRetiredCount > 0
        ? ((activeVehicles / nonRetiredCount) * 100).toFixed(1)
        : 0;

    return {
      activeVehicles,
      availableVehicles,
      inShopVehicles,
      retiredVehicles,
      activeTrips,
      pendingTrips,
      driversOnDuty,
      fleetUtilization,
    };
  },
};

window.TransitOpsDB = DB;
