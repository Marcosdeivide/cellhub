
const express = require("express");
const cors = require("cors");
require("dotenv").config();

// Criando a aplicação Express
const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Rota inicial
app.get("/", (req, res) => {
    res.json({
        mensagem: "CellHub API funcionando!",
        status: "online"
    });
});

// Porta do servidor
const PORT = process.env.PORT || 3000;

// Inicialização
app.listen(PORT, () => {
    console.log(`CellHub API rodando na porta ${PORT}`);
});
