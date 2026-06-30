# SOURDATE — Product Requirements Document

## Vision
Application mobile (Expo React Native) qui améliore l'autonomie des personnes
sourdes et malentendantes en regroupant communication, sécurité et déplacement
dans une expérience unique, premium et accessible.

Slogan : **Communiquer · Se déplacer · Rester en sécurité.**

## Public cible
Personnes sourdes & malentendantes, familles, enseignants, interprètes,
professionnels de santé — focus initial sur la Côte d'Ivoire (français).

## MVP livré
1. **Authentification email/mot de passe** (JWT, FastAPI + Mongo).
   - Essai gratuit automatique de **7 jours** à l'inscription.
   - Paywall obligatoire dès que l'essai expire.
2. **Communiquer** (onglet Hub principal)
   - **Voix → Texte** : enregistrement audio → OpenAI Whisper (français).
   - **Texte → Voix** : OpenAI TTS (voix `nova`) joué via expo-audio.
   - **Conversation alternée** : bulles, micro + envoi vocal, copie.
3. **Détection des sons** (sentinelle visuelle)
   - Scanner radar animé. Boucle d'enregistrements de 5s puis classification
     par Whisper + LLM (gpt-4o-mini) sur 17 catégories
     (chien, sirènes, alarme incendie, bébé, sonnette, klaxon, tonnerre, etc.).
   - Sur détection critique : flash écran + vibrations + alerte plein écran.
4. **Bouton SOS**
   - Maintien 3 s pour déclencher.
   - Récupère la position GPS (expo-location), notifie les contacts d'urgence.
   - CRUD contacts d'urgence + appel direct (`tel:`).
5. **Profil** : préférences accessibilité (flash, vibrations, contraste élevé),
   état d'abonnement, déconnexion.
6. **Paywall Premium**
   - Stripe Checkout via `emergentintegrations.payments.stripe` (proxy Emergent).
   - 2 000 FCFA / mois (≈ 3,33 USD), ouvert dans `expo-web-browser`.
   - Polling de statut côté client + activation de l'abonnement côté backend.

## Stack technique
- **Frontend** : Expo SDK 54, expo-router, expo-audio, expo-location,
  expo-web-browser, react-native-keyboard-controller, react-native-safe-area-context,
  lucide-react-native.
- **Backend** : FastAPI, Motor (MongoDB), JWT (pyjwt), bcrypt.
- **IA** : `emergentintegrations` (Whisper, TTS, LlmChat gpt-4o-mini).
- **Paiement** : `emergentintegrations.payments.stripe`.
- **Stockage local** : `@/src/utils/storage` (SecureStore pour le token).

## Catégories sonores reconnues
chien, ambulance, police, pompiers, alarme incendie, bébé qui pleure,
quelqu'un frappe, sonnette, klaxon, véhicule en approche, tonnerre, explosion,
train, parole, musique, silence, inconnu.

## Évolutions prévues
- Carte adaptée (Mapbox) + lieux utiles
- Dictionnaire LSF, modules d'apprentissage, chat & appels vidéo
- Abonnements récurrents Stripe (au lieu de paiements 1-mois)
- Détection embarquée TensorFlow Lite (build natif)
- Notifications push (build natif)
