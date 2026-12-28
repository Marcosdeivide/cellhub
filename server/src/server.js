require("dotenv").config();

const express = require("express");
const cors = require("cors");

const estoqueRoutes = require("./routes/estoque.routes");
const osRoutes = require("./routes/os.routes");
const financeiroRoutes = require("./routes/financeiro.routes");
const dashboardRoutes = require("./routes/dashboard.routes");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

app.use("/api", (req, res, next) => {
    const empresaId = process.env.DEFAULT_EMPRESA_ID;

    if (!empresaId) {
        return res.status(500).json({
            erro: "DEFAULT_EMPRESA_ID não configurado no arquivo .env."
        });
    }

    req.empresaId = empresaId;
    next();
});

app.get("/api/health", (req, res) => {
    res.json({
        status: "ok",
        mensagem: "CellHub API funcionando."
    });
});

app.use("/api/estoque", estoqueRoutes);
app.use("/api/os", osRoutes);
app.use("/api/financeiro", financeiroRoutes);
app.use("/api/dashboard", dashboardRoutes);

app.use((req, res) => {
    res.status(404).json({
        erro: "Rota não encontrada."
    });
});

app.use((erro, req, res, next) => {
    console.error("Erro na API:", erro);

    res.status(500).json({
        erro: "Erro interno no servidor."
    });
});

app.listen(PORT, () => {
    console.log(`CellHub API rodando em http://localhost:${PORT}`);
});