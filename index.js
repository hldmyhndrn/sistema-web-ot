// PARA INSTALAR LAS DEPENDENCIAS: npm install
// PARA CORRER EL PROYECTO:  npm run dev

const express = require("express");
const app = express();
const mysql = require("mysql2");
const PORT = 3000;

// Middleware para parsear JSON
app.use(express.json());

// Crear conexión a MySQL (Ajusten user y password a los suyos)
const db = mysql.createConnection({
    host: "localhost",
    user: "root",
    password: "", // El ayudante debe colocar aquí su contraseña local 
    database: "gestion_ot_db"
});

// ==========================================================
// PARTE 1: SERVICIO #1 - Listar Cliente
// Endpoints en kebab-case, variables en camelCase
// ==========================================================
app.get("/work-order-system/customer", (req, res) => {
    const idCustomer = req.query["id-customer"];

    const sqlCliente = `
        SELECT c.id_cliente, c.nom_cliente, c.apepat_cliente, c.apemat_cliente, c.correo_cliente, c.rut_cliente, e.nom_estado_cliente 
        FROM CLIENTE c 
        JOIN ESTADO_CLIENTE e ON c.id_estado_cliente = e.id_estado_cliente 
        WHERE c.id_cliente = ?`;

    db.query(sqlCliente, [idCustomer], (err, resultCliente) => {
        if (err) return enviarErrorServidor(res, err);

        if (resultCliente.length === 0) {
            return res.status(404).json({
                "status": "error", "code": 404, "message": "Recurso no encontrado",
                "data": { "observation": "el cliente no existe " }
            });
        }

        const customerInfo = resultCliente[0];

        // Buscar Direcciones (Nidación de callbacks estilo ayudantía)
        db.query("SELECT tipo_direccion, calle, nom_comuna FROM DIRECCION WHERE id_cliente = ?", [idCustomer], (err, resultDir) => {
            if (err) return enviarErrorServidor(res, err);

            let addressObj = {};
            resultDir.forEach(addr => {
                addressObj[addr.tipo_direccion] = { "street": `${addr.calle}, ${addr.nom_comuna}` };
            });

            // Buscar Servicios Activos
            const sqlServicios = `
                SELECT s.id_servicio, s.nom_servicio, p.id_prestacion, p.nom_prestacion 
                FROM ACTIVO_SERVICIO ac 
                JOIN SERVICIO s ON ac.id_servicio = s.id_servicio 
                JOIN PRESTACION_SERVICIO ps ON s.id_servicio = ps.id_servicio 
                JOIN PRESTACION p ON ps.id_prestacion = p.id_prestacion 
                WHERE ac.id_cliente = ?`;

            db.query(sqlServicios, [idCustomer], (err, resultServ) => {
                if (err) return enviarErrorServidor(res, err);

                const serviceMap = new Map();
                resultServ.forEach(row => {
                    if (!serviceMap.has(row.id_servicio)) {
                        serviceMap.set(row.id_servicio, { idService: row.id_servicio.toString(), serviceName: row.nom_servicio, provisionList: [] });
                    }
                    serviceMap.get(row.id_servicio).provisionList.push({ idProvision: row.id_prestacion.toString(), provisionName: row.nom_prestacion });
                });

                // Buscar Equipos Activos
                const sqlEquipos = `
                    SELECT e.id_equipo, e.nom_equipo, p.id_prestacion, p.nom_prestacion 
                    FROM ACTIVO_EQUIPO ae 
                    JOIN EQUIPO e ON ae.id_equipo = e.id_equipo 
                    JOIN PRESTACION_EQUIPO pe ON e.id_equipo = pe.id_equipo 
                    JOIN PRESTACION p ON pe.id_prestacion = p.id_prestacion 
                    WHERE ae.id_cliente = ?`;

                db.query(sqlEquipos, [idCustomer], (err, resultEq) => {
                    if (err) return enviarErrorServidor(res, err);

                    const equipmentMap = new Map();
                    resultEq.forEach(row => {
                        if (!equipmentMap.has(row.id_equipo)) {
                            equipmentMap.set(row.id_equipo, { idEquipment: row.id_equipo.toString(), equipmentName: row.nom_equipo, provisionList: [] });
                        }
                        equipmentMap.get(row.id_equipo).provisionList.push({ idProvision: row.id_prestacion.toString(), provisionName: row.nom_prestacion });
                    });

                    // Respuesta Final
                    res.json({
                        "status": "success", "code": 200, "message": "Solicitud procesada correctamente",
                        "data": {
                            "customer": {
                                "idCustomer": customerInfo.id_cliente.toString(),
                                "name": customerInfo.nom_cliente,
                                "lastName": customerInfo.apepat_cliente,
                                "motherMaidenName": customerInfo.apemat_cliente,
                                "dni": customerInfo.rut_cliente,
                                "email": customerInfo.correo_cliente,
                                "status": customerInfo.nom_estado_cliente,
                                "address": addressObj
                            },
                            "serviceList": Array.from(serviceMap.values()),
                            "equipmentList": Array.from(equipmentMap.values())
                        }
                    });
                });
            });
        });
    });
});

// ==========================================================
// PARTE 2: SERVICIO #2 - Obtener lista de servicios
// ==========================================================
app.get("/work-order-system/get-services", (req, res) => {
    const idProvision = req.query["id-provision"];
    const idService = req.query["id-service"];

    let sql = `
        SELECT s.id_servicio, s.nom_servicio, p.id_prestacion, p.nom_prestacion 
        FROM SERVICIO s 
        JOIN PRESTACION_SERVICIO ps ON s.id_servicio = ps.id_servicio 
        JOIN PRESTACION p ON ps.id_prestacion = p.id_prestacion 
        WHERE s.vigencia = TRUE`;
    let params = [];

    if (idProvision) {
        sql += ` AND p.id_prestacion = ?`;
        params.push(idProvision);
    } else if (idService) {
        sql += ` AND s.id_servicio = ?`;
        params.push(idService);
    }

    db.query(sql, params, (err, results) => {
        if (err) return enviarErrorServidor(res, err);

        if (results.length === 0) {
            return res.status(404).json({
                "status": "error", "code": 404, "message": "Recurso no encontrado",
                "data": { "observation": " No hay servicios vigentes en el sistema" }
            });
        }

        const serviceMap = new Map();
        results.forEach(row => {
            if (!serviceMap.has(row.id_servicio)) {
                serviceMap.set(row.id_servicio, { idService: row.id_servicio.toString(), serviceName: row.nom_servicio, provisionList: [] });
            }
            serviceMap.get(row.id_servicio).provisionList.push({ idProvision: row.id_prestacion.toString(), provisionName: row.nom_prestacion });
        });

        res.json({
            "status": "success", "code": "200", "message": "Solicitud procesada correctamente",
            "data": { "serviceList": Array.from(serviceMap.values()) }
        });
    });
});

// ==========================================================
// PARTE 3: SERVICIO #3 - Obtener lista de equipos
// ==========================================================
app.get("/work-order-system/get-equipment", (req, res) => {
    const idProvision = req.query["id-provision"];
    const idEquipment = req.query["id-equipment"];

    let sql = `
        SELECT e.id_equipo, e.nom_equipo, p.id_prestacion, p.nom_prestacion 
        FROM EQUIPO e 
        JOIN PRESTACION_EQUIPO pe ON e.id_equipo = pe.id_equipo 
        JOIN PRESTACION p ON pe.id_prestacion = p.id_prestacion 
        WHERE e.vigencia = TRUE`;
    let params = [];

    if (idProvision) {
        sql += ` AND p.id_prestacion = ?`;
        params.push(idProvision);
    } else if (idEquipment) {
        sql += ` AND e.id_equipo = ?`;
        params.push(idEquipment);
    }

    db.query(sql, params, (err, results) => {
        if (err) return enviarErrorServidor(res, err);

        if (results.length === 0) {
            return res.status(404).json({
                "status": "error", "code": 404, "message": "Recurso no encontrado",
                "data": { "observation": " No hay equipos vigentes en el sistema" }
            });
        }

        const equipmentMap = new Map();
        results.forEach(row => {
            if (!equipmentMap.has(row.id_equipo)) {
                equipmentMap.set(row.id_equipo, { idEquipment: row.id_equipo.toString(), equipmentName: row.nom_equipo, provisionList: [] });
            }
            equipmentMap.get(row.id_equipo).provisionList.push({ idProvision: row.id_prestacion.toString(), provisionName: row.nom_prestacion });
        });

        res.json({
            "status": "success", "code": 200, "message": "Solicitud procesada correctamente",
            "data": { "equipmentList": Array.from(equipmentMap.values()) }
        });
    });
});

// ==========================================================
// PARTE 4: SERVICIO #4 - Registrar una oferta
// ==========================================================

// 1. Validar Prestaciones (Debe ser una sola función separada según la rúbrica)
function validarPrestacionesExisten(provisionList, callback) {
    if (!provisionList || provisionList.length === 0) return callback(null, true);
    const placeholders = provisionList.map(() => '?').join(',');
    const sql = `SELECT id_prestacion FROM PRESTACION WHERE id_prestacion IN (${placeholders})`;
    db.query(sql, provisionList, (err, results) => {
        if (err) return callback(err);
        callback(null, results.length === provisionList.length);
    });
}

// 2. Validar Servicios del Plan (Función separada)
function validarServiciosPlan(serviceList, provisionList, callback) {
    if (!serviceList || serviceList.length === 0) return callback(null, true);
    const placeholdersSrv = serviceList.map(() => '?').join(',');
    const placeholdersProv = provisionList.map(() => '?').join(',');
    const sql = `SELECT id_servicio FROM PRESTACION_SERVICIO WHERE id_servicio IN (${placeholdersSrv}) AND id_prestacion NOT IN (${placeholdersProv})`;
    db.query(sql, [...serviceList, ...provisionList], (err, results) => {
        if (err) return callback(err);
        callback(null, results.length === 0);
    });
}

// 3. Validar Equipos del Plan (Función separada)
function validarEquiposPlan(equipmentList, provisionList, callback) {
    if (!equipmentList || equipmentList.length === 0) return callback(null, true);
    const placeholdersEq = equipmentList.map(() => '?').join(',');
    const placeholdersProv = provisionList.map(() => '?').join(',');
    const sql = `SELECT id_equipo FROM PRESTACION_EQUIPO WHERE id_equipo IN (${placeholdersEq}) AND id_prestacion NOT IN (${placeholdersProv})`;
    db.query(sql, [...equipmentList, ...provisionList], (err, results) => {
        if (err) return callback(err);
        callback(null, results.length === 0);
    });
}

// 4. Función de Registro (Separada de las validaciones)
function registrarOfertaYRelaciones(offerName, provisionList, serviceList, equipmentList, res) {
    db.query("INSERT INTO OFERTA (nom_oferta) VALUES (?)", [offerName], (err, result) => {
        if (err) return enviarErrorServidor(res, err);
        const idOffer = result.insertId;

        // Registrar las relaciones (simplificado a la usanza de la ayudantía)
        provisionList.forEach(id => db.query("INSERT INTO PRESTACION_OFERTA (id_oferta, id_prestacion) VALUES (?, ?)", [idOffer, id]));
        serviceList.forEach(id => db.query("INSERT INTO SERVICIO_OFERTA (id_oferta, id_servicio) VALUES (?, ?)", [idOffer, id]));
        equipmentList.forEach(id => db.query("INSERT INTO EQUIPO_OFERTA (id_oferta, id_equipo) VALUES (?, ?)", [idOffer, id]));

        res.json({
            "status": "success",
            "code": "200", 
            "message": "Solicitud procesada correctamente",
            "data": {
                "idOffer": idOffer.toString(),
                "offerName": offerName
            }
        });
    });
}

app.post("/work-order-system/create-offer", (req, res) => {
    const { offerName, provisionList, serviceList, equipmentList } = req.body;

    // Ejecución secuencial de validaciones [cite: 204]
    validarPrestacionesExisten(provisionList, (err, valido) => {
        if (err) return enviarErrorServidor(res, err);
        if (!valido) {
            return res.status(404).json({ "status": "error", "code": 404, "message": "Recurso no encontrado", "data": { "observation": "Una o mas prestaciones indicadas no existen" }});
        }

        validarServiciosPlan(serviceList, provisionList, (err, validoSrv) => {
            if (err) return enviarErrorServidor(res, err);
            if (!validoSrv) {
                return res.status(404).json({ "status": "error", "code": 404, "message": "Recurso no encontrado", "data": { "observation": "Hay servicios que no corresponden a las prestaciones del plan" }});
            }

            validarEquiposPlan(equipmentList, provisionList, (err, validoEq) => {
                if (err) return enviarErrorServidor(res, err);
                if (!validoEq) {
                    return res.status(404).json({ "status": "error", "code": 404, "message": "Recurso no encontrado", "data": { "observation": "Hay equipos que no corresponden a las prestaciones del plan" }});
                }

                // Si todo es válido, registrar
                registrarOfertaYRelaciones(offerName, provisionList, serviceList, equipmentList, res);
            });
        });
    });
});

// Función auxiliar para errores inesperados
function enviarErrorServidor(res, err) {
    return res.status(500).json({
        "status": "error", "code": 500, "message": "Error al procesar la solicitud",
        "data": { "observation": err.message }
    });
}

// Conectar a la base de datos
db.connect((err) => {
    if (err) {
        console.error("Error conectando a MySQL:", err);
        return;
    }
    console.log("Conectado a MySQL");
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
});