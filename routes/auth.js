// routes/auth.js
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const mysql = require('mysql2/promise');
require('dotenv').config();

const db = mysql.createPool({
  host: 'localhost',
  user: 'root',
  password: '',
  database: 'classroom_projets'
});

router.post('/login', async (req, res) => {
  const { email, mot_de_passe } = req.body;

  try {
    const [rows] = await db.execute('SELECT * FROM utilisateur WHERE email = ?', [email]);
    if (rows.length === 0) return res.status(401).json({ message: 'Utilisateur non trouvé' });

    const user = rows[0];
    const valid = await bcrypt.compare(mot_de_passe, user.mot_de_passe);

    if (!valid) return res.status(401).json({ message: 'Mot de passe incorrect' });

    const token = jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET || 'secret', {
      expiresIn: '2h'
    });

    res.json({
      token,
      user: {
        id: user.id,
        nom: user.nom,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


router.post('/register', async (req, res) => {
  const { nom, email, mot_de_passe, role, matricule, specialite } = req.body;

  if (!nom || !email || !mot_de_passe || !role) {
    return res.status(400).json({ message: 'Champs requis manquants.' });
  }

  try {
    // Vérifie si l'utilisateur existe déjà
    const [check] = await db.execute('SELECT * FROM utilisateur WHERE email = ?', [email]);
    if (check.length > 0) {
      return res.status(409).json({ message: 'Email déjà utilisé.' });
    }

    // Hasher le mot de passe
    const hashedPassword = await bcrypt.hash(mot_de_passe, 10);

    // Insérer dans utilisateur
    const [result] = await db.execute(
      'INSERT INTO utilisateur (nom, email, mot_de_passe, role) VALUES (?, ?, ?, ?)',
      [nom, email, hashedPassword, role]
    );

    const utilisateurId = result.insertId;

    // Insérer dans la table étendue selon le rôle
    if (role === 'etudiant') {
      await db.execute('INSERT INTO etudiant (id, matricule) VALUES (?, ?)', [
        utilisateurId,
        matricule || null
      ]);
    } else if (role === 'professeur') {
      await db.execute('INSERT INTO professeur (id, specialite) VALUES (?, ?)', [
        utilisateurId,
        specialite || null
      ]);
    }

    res.status(201).json({ message: 'Inscription réussie !' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
});


module.exports = router;
