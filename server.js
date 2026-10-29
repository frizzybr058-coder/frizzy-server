
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*' }
});

// Permitir chamadas do Host e do APK.
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  next();
});

app.use(express.json({ limit: '10mb' }));

// Salas mantidas na memória do servidor.
const salasAtivas = Object.create(null);
const salasHttp = Object.create(null);

// Página principal.
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'online',
    service: 'Frizzy Server',
    endpoints: [
      'GET /api/room/:codigo',
      'POST /api/room/update'
    ]
  });
});

// Verificação de funcionamento.
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok' });
});

// O Host publica os dados da sala.
app.post('/api/room/update', (req, res) => {
  const { roomCode, totalMods, mods } = req.body || {};
  const codigo = String(roomCode || '').trim().toUpperCase();

  if (!codigo) {
    return res.status(400).json({
      error: 'O campo roomCode é obrigatório.'
    });
  }

  if (mods !== undefined && !Array.isArray(mods)) {
    return res.status(400).json({
      error: 'O campo mods precisa ser uma lista.'
    });
  }

  const listaMods = Array.isArray(mods) ? mods : [];

  salasHttp[codigo] = {
    roomCode: codigo,
    totalMods: Number.isFinite(Number(totalMods))
      ? Number(totalMods)
      : listaMods.length,
    mods: listaMods,
    updatedAt: new Date().toISOString()
  };

  console.log(
    `Sala HTTP publicada: ${codigo} (${listaMods.length} mods)`
  );

  return res.status(200).json({
    success: true,
    message: 'Sala publicada.',
    room: salasHttp[codigo]
  });
});

// O APK consulta a sala por código.
app.get('/api/room/:codigo', (req, res) => {
  const codigo = String(req.params.codigo || '')
    .trim()
    .toUpperCase();

  const sala = salasHttp[codigo];

  if (!sala) {
    return res.status(404).json({
      error: 'Sala não encontrada ou ainda não publicada.',
      roomCode: codigo
    });
  }

  return res.status(200).json(sala);
});

// Sistema de salas em tempo real via Socket.IO.
io.on('connection', (socket) => {
  console.log('Novo usuário conectado:', socket.id);

  socket.on('host-criar-sala', (dados = {}) => {
    const codigo = String(dados.codigo || '')
      .trim()
      .toUpperCase();

    if (!codigo) {
      socket.emit('entrada-negada', {
        mensagem: 'Código da sala obrigatório.'
      });
      return;
    }

    const { ip, porta } = dados;

    salasAtivas[codigo] = {
      codigo,
      ip,
      porta,
      hostId: socket.id,
      jogadores: []
    };

    console.log(`Sala Socket.IO criada: ${codigo}`);

    socket.emit('sala-criada-sucesso', { codigo });
  });

  socket.on('cliente-entrar-sala', (dados = {}) => {
    const codigo = String(dados.codigo || '')
      .trim()
      .toUpperCase();

    const nickname = String(dados.nickname || 'Jogador').trim();
    const sala = salasAtivas[codigo];

    if (sala) {
      sala.jogadores.push(nickname);
      socket.join(codigo);

      socket.emit('entrada-permitida', sala);

      io.to(sala.hostId).emit('novo-jogador', {
        nickname
      });

      console.log(`Jogador ${nickname} entrou na sala ${codigo}`);
    } else {
      socket.emit('entrada-negada', {
        mensagem: 'Código inválido ou sala offline.'
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('Usuário desconectado:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});
