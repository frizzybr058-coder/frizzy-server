const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" }
});

let salasAtivas = {};

io.on('connection', (socket) => {
  console.log('Novo usuário conectado:', socket.id);

  socket.on('host-criar-sala', (dados) => {
    const { codigo, ip, porta } = dados;
    salasAtivas[codigo] = { ip, porta, hostId: socket.id, jogadores: [] };
    console.log(`Sala criada com o código: ${codigo}`);
    socket.emit('sala-criada-sucesso', { codigo });
  });

  socket.on('cliente-entrar-sala', (dados) => {
    const { codigo, nickname } = dados;
    if (salasAtivas[codigo]) {
      salasAtivas[codigo].jogadores.push(nickname);
      socket.join(codigo);
      
      socket.emit('entrada-permitida', salasAtivas[codigo]);
      io.to(salasAtivas[codigo].hostId).emit('novo-jogador', { nickname });
      console.log(`Jogador ${nickname} entrou na sala ${codigo}`);
    } else {
      socket.emit('entrada-negada', { mensagem: 'Código de acesso inválido ou servidor offline!' });
    }
  });

  socket.on('disconnect', () => {
    console.log('Usuário desconectado:', socket.id);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Servidor rodando na porta ${PORT}`);
});