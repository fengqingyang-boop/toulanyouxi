const GRAVITY = -9.8 * 3;
const COURT_WIDTH = 15;
const COURT_LENGTH = 28;
const HOOP_HEIGHT = 3.05;
const HOOP_RADIUS = 0.45;
const BALL_RADIUS = 0.12;
const PLAYER_HEIGHT = 1.9;
const PLAYER_RADIUS = 0.4;

const GameState = {
    MENU: 'menu',
    PLAYING: 'playing',
    SHOOTING: 'shooting',
    DUNKING: 'dunking'
};

class BasketballGame {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.clock = new THREE.Clock();
        
        this.state = GameState.MENU;
        this.score = 0;
        
        this.player = {
            position: new THREE.Vector3(0, 0, 0),
            velocity: new THREE.Vector3(0, 0, 0),
            rotation: 0,
            speed: 8,
            hasBall: true,
            dribbleTimer: 0,
            dribbleHeight: 0,
            mesh: null
        };
        
        this.ball = {
            position: new THREE.Vector3(0, 0, 0),
            velocity: new THREE.Vector3(0, 0, 0),
            angularVelocity: 0,
            isDribbling: true,
            isInAir: false,
            mesh: null
        };
        
        this.hoop = {
            position: new THREE.Vector3(0, HOOP_HEIGHT, -10),
            radius: HOOP_RADIUS,
            scoreTrigger: null
        };
        
        this.input = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            space: false,
            q: false
        };
        
        this.shooting = {
            isAiming: false,
            power: 0,
            maxPower: 100,
            powerIncrement: 80,
            direction: new THREE.Vector3(0, 1, 0),
            mouseX: 0,
            mouseY: 0
        };
        
        this.cameraSettings = {
            distance: 6,
            height: 2.5,
            angle: 0,
            targetAngle: 0,
            smoothness: 0.1
        };
        
        this.particles = [];
        this.audioContext = null;
        
        this.init();
        this.setupEventListeners();
        this.animate();
    }
    
    init() {
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x87CEEB);
        this.scene.fog = new THREE.Fog(0x87CEEB, 50, 200);
        
        this.camera = new THREE.PerspectiveCamera(
            60,
            window.innerWidth / window.innerHeight,
            0.1,
            1000
        );
        
        this.renderer = new THREE.WebGLRenderer({
            canvas: document.getElementById('gameCanvas'),
            antialias: true,
            shadowMap: { enabled: true }
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.0;
        
        this.setupLights();
        this.createCourt();
        this.createHoop();
        this.createPlayer();
        this.createBall();
        this.createEnvironment();
        
        this.initAudio();
    }
    
    initAudio() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (e) {
            console.log('Audio not supported');
        }
    }
    
    playSound(frequency, duration, type = 'sine') {
        if (!this.audioContext) return;
        
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();
        
        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);
        
        oscillator.frequency.value = frequency;
        oscillator.type = type;
        
        gainNode.gain.setValueAtTime(0.3, this.audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, this.audioContext.currentTime + duration);
        
        oscillator.start();
        oscillator.stop(this.audioContext.currentTime + duration);
    }
    
    setupLights() {
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.4);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
        directionalLight.position.set(10, 20, 10);
        directionalLight.castShadow = true;
        directionalLight.shadow.mapSize.width = 2048;
        directionalLight.shadow.mapSize.height = 2048;
        directionalLight.shadow.camera.near = 0.5;
        directionalLight.shadow.camera.far = 500;
        directionalLight.shadow.camera.left = -30;
        directionalLight.shadow.camera.right = 30;
        directionalLight.shadow.camera.top = 30;
        directionalLight.shadow.camera.bottom = -30;
        directionalLight.shadow.bias = -0.0001;
        this.scene.add(directionalLight);
        
        const fillLight = new THREE.DirectionalLight(0xffeedd, 0.4);
        fillLight.position.set(-10, 10, -10);
        this.scene.add(fillLight);
        
        const rimLight = new THREE.DirectionalLight(0x88ccff, 0.3);
        rimLight.position.set(0, 15, -20);
        this.scene.add(rimLight);
        
        const hemiLight = new THREE.HemisphereLight(0x87CEEB, 0x8B4513, 0.3);
        this.scene.add(hemiLight);
    }
    
    createCourt() {
        const courtGeometry = new THREE.PlaneGeometry(COURT_WIDTH, COURT_LENGTH);
        const courtMaterial = new THREE.MeshStandardMaterial({
            color: 0xD2691E,
            roughness: 0.8,
            metalness: 0.1
        });
        
        const court = new THREE.Mesh(courtGeometry, courtMaterial);
        court.rotation.x = -Math.PI / 2;
        court.position.y = 0;
        court.receiveShadow = true;
        this.scene.add(court);
        
        this.addCourtLines();
        
        const outOfBounds = new THREE.Mesh(
            new THREE.PlaneGeometry(COURT_WIDTH + 4, COURT_LENGTH + 4),
            new THREE.MeshStandardMaterial({ color: 0x2F4F4F, roughness: 0.9 })
        );
        outOfBounds.rotation.x = -Math.PI / 2;
        outOfBounds.position.y = -0.01;
        outOfBounds.receiveShadow = true;
        this.scene.add(outOfBounds);
    }
    
    addCourtLines() {
        const lineMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 });
        const lines = [];
        
        const halfCourt = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(-COURT_WIDTH/2, 0.01, 0),
            new THREE.Vector3(COURT_WIDTH/2, 0.01, 0)
        ]);
        lines.push(new THREE.Line(halfCourt, lineMaterial));
        
        const centerCircle = this.createCircle(1.8, 0xffffff);
        centerCircle.position.set(0, 0.01, 0);
        lines.push(centerCircle);
        
        const keyWidth = 4.9;
        const keyLength = 5.8;
        
        const freeThrowCircle = this.createCircle(1.8, 0xffffff);
        freeThrowCircle.position.set(0, 0.01, -COURT_LENGTH/2 + keyLength);
        lines.push(freeThrowCircle);
        
        const keyPoints = [
            new THREE.Vector3(-keyWidth/2, 0.01, -COURT_LENGTH/2),
            new THREE.Vector3(-keyWidth/2, 0.01, -COURT_LENGTH/2 + keyLength),
            new THREE.Vector3(keyWidth/2, 0.01, -COURT_LENGTH/2 + keyLength),
            new THREE.Vector3(keyWidth/2, 0.01, -COURT_LENGTH/2),
            new THREE.Vector3(-keyWidth/2, 0.01, -COURT_LENGTH/2)
        ];
        const keyLine = new THREE.BufferGeometry().setFromPoints(keyPoints);
        lines.push(new THREE.Line(keyLine, lineMaterial));
        
        const threePointArc = this.createThreePointArc();
        lines.push(threePointArc);
        
        lines.forEach(line => this.scene.add(line));
    }
    
    createCircle(radius, color) {
        const points = [];
        for (let i = 0; i <= 64; i++) {
            const angle = (i / 64) * Math.PI * 2;
            points.push(new THREE.Vector3(
                Math.cos(angle) * radius,
                0.01,
                Math.sin(angle) * radius
            ));
        }
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color }));
    }
    
    createThreePointArc() {
        const points = [];
        const radius = 6.75;
        const startAngle = -Math.PI / 3;
        const endAngle = Math.PI / 3;
        
        for (let i = 0; i <= 64; i++) {
            const t = i / 64;
            const angle = startAngle + (endAngle - startAngle) * t;
            points.push(new THREE.Vector3(
                Math.cos(angle) * radius,
                0.01,
                -COURT_LENGTH/2 + 1.57 + Math.sin(angle) * radius
            ));
        }
        
        const geometry = new THREE.BufferGeometry().setFromPoints(points);
        return new THREE.Line(geometry, new THREE.LineBasicMaterial({ color: 0xffffff }));
    }
    
    createHoop() {
        const poleGeometry = new THREE.CylinderGeometry(0.08, 0.08, 4, 8);
        const metalMaterial = new THREE.MeshStandardMaterial({
            color: 0xff4500,
            roughness: 0.4,
            metalness: 0.6
        });
        
        const pole = new THREE.Mesh(poleGeometry, metalMaterial);
        pole.position.set(0, 2, -COURT_LENGTH/2 - 1.2);
        pole.castShadow = true;
        this.scene.add(pole);
        
        const backboardGeometry = new THREE.BoxGeometry(1.8, 1.05, 0.05);
        const glassMaterial = new THREE.MeshPhysicalMaterial({
            color: 0xffffff,
            metalness: 0.1,
            roughness: 0.1,
            transparent: true,
            opacity: 0.3,
            clearcoat: 1.0
        });
        
        const backboard = new THREE.Mesh(backboardGeometry, glassMaterial);
        backboard.position.set(0, HOOP_HEIGHT + 0.3, -COURT_LENGTH/2 - 0.6);
        backboard.castShadow = true;
        this.scene.add(backboard);
        
        const frameGeometry = new THREE.BoxGeometry(1.9, 1.15, 0.08);
        const frameMaterial = new THREE.MeshStandardMaterial({
            color: 0x333333,
            metalness: 0.8,
            roughness: 0.2
        });
        const frame = new THREE.Mesh(frameGeometry, frameMaterial);
        frame.position.copy(backboard.position);
        frame.position.z -= 0.05;
        this.scene.add(frame);
        
        const targetGeometry = new THREE.BoxGeometry(0.5, 0.35, 0.02);
        const targetMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });
        const target = new THREE.Mesh(targetGeometry, targetMaterial);
        target.position.set(0, HOOP_HEIGHT + 0.15, -COURT_LENGTH/2 - 0.58);
        this.scene.add(target);
        
        this.createRim();
        this.createNet();
    }
    
    createRim() {
        const rimShape = new THREE.Shape();
        const radius = HOOP_RADIUS;
        
        for (let i = 0; i <= 64; i++) {
            const angle = (i / 64) * Math.PI * 2;
            const x = Math.cos(angle) * radius;
            const z = Math.sin(angle) * radius;
            
            if (i === 0) {
                rimShape.moveTo(x, z);
            } else {
                rimShape.lineTo(x, z);
            }
        }
        
        const extrudeSettings = {
            steps: 1,
            depth: 0.02,
            bevelEnabled: false
        };
        
        const rimGeometry = new THREE.ExtrudeGeometry(rimShape, extrudeSettings);
        const rimMaterial = new THREE.MeshStandardMaterial({
            color: 0xff6600,
            metalness: 0.8,
            roughness: 0.2
        });
        
        const rim = new THREE.Mesh(rimGeometry, rimMaterial);
        rim.position.set(0, HOOP_HEIGHT, -COURT_LENGTH/2);
        rim.rotation.x = Math.PI / 2;
        rim.castShadow = true;
        this.scene.add(rim);
        
        const hoopTriggerGeometry = new THREE.CircleGeometry(HOOP_RADIUS - 0.1, 32);
        const hoopTriggerMaterial = new THREE.MeshBasicMaterial({
            color: 0x00ff00,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide
        });
        this.hoop.scoreTrigger = new THREE.Mesh(hoopTriggerGeometry, hoopTriggerMaterial);
        this.hoop.scoreTrigger.position.set(0, HOOP_HEIGHT - 0.1, -COURT_LENGTH/2);
        this.hoop.scoreTrigger.rotation.x = Math.PI / 2;
        this.scene.add(this.hoop.scoreTrigger);
    }
    
    createNet() {
        const netGroup = new THREE.Group();
        const netMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8 });
        
        const segments = 8;
        const rings = 6;
        
        for (let r = 0; r < rings; r++) {
            const ringRadius = HOOP_RADIUS * (1 - r * 0.12);
            const points = [];
            
            for (let s = 0; s <= segments; s++) {
                const angle = (s / segments) * Math.PI * 2;
                points.push(new THREE.Vector3(
                    Math.cos(angle) * ringRadius,
                    -r * 0.15,
                    Math.sin(angle) * ringRadius
                ));
            }
            
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(geometry, netMaterial);
            netGroup.add(line);
        }
        
        for (let s = 0; s < segments; s++) {
            const angle = (s / segments) * Math.PI * 2;
            const points = [];
            
            for (let r = 0; r < rings; r++) {
                const ringRadius = HOOP_RADIUS * (1 - r * 0.12);
                points.push(new THREE.Vector3(
                    Math.cos(angle) * ringRadius,
                    -r * 0.15,
                    Math.sin(angle) * ringRadius
                ));
            }
            
            const geometry = new THREE.BufferGeometry().setFromPoints(points);
            const line = new THREE.Line(geometry, netMaterial);
            netGroup.add(line);
        }
        
        netGroup.position.set(0, HOOP_HEIGHT, -COURT_LENGTH/2);
        this.scene.add(netGroup);
    }
    
    createPlayer() {
        const playerGroup = new THREE.Group();
        
        const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x4169E1, roughness: 0.7 });
        const skinMaterial = new THREE.MeshStandardMaterial({ color: 0xDEB887, roughness: 0.8 });
        const shoeMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6 });
        
        const torsoGeometry = new THREE.CylinderGeometry(0.25, 0.3, 0.6, 16);
        const torso = new THREE.Mesh(torsoGeometry, bodyMaterial);
        torso.position.y = 1.3;
        torso.castShadow = true;
        playerGroup.add(torso);
        
        const headGeometry = new THREE.SphereGeometry(0.18, 16, 16);
        const head = new THREE.Mesh(headGeometry, skinMaterial);
        head.position.y = 1.8;
        head.castShadow = true;
        playerGroup.add(head);
        
        const armGeometry = new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8);
        
        const leftArm = new THREE.Mesh(armGeometry, skinMaterial);
        leftArm.position.set(-0.35, 1.4, 0);
        leftArm.rotation.z = 0.3;
        leftArm.castShadow = true;
        playerGroup.add(leftArm);
        
        const rightArm = new THREE.Mesh(armGeometry, skinMaterial);
        rightArm.position.set(0.35, 1.4, 0);
        rightArm.rotation.z = -0.3;
        rightArm.castShadow = true;
        playerGroup.add(rightArm);
        
        const legGeometry = new THREE.CylinderGeometry(0.08, 0.08, 0.7, 8);
        
        const leftLeg = new THREE.Mesh(legGeometry, bodyMaterial);
        leftLeg.position.set(-0.12, 0.6, 0);
        leftLeg.castShadow = true;
        playerGroup.add(leftLeg);
        
        const rightLeg = new THREE.Mesh(legGeometry, bodyMaterial);
        rightLeg.position.set(0.12, 0.6, 0);
        rightLeg.castShadow = true;
        playerGroup.add(rightLeg);
        
        const footGeometry = new THREE.BoxGeometry(0.12, 0.08, 0.2);
        
        const leftFoot = new THREE.Mesh(footGeometry, shoeMaterial);
        leftFoot.position.set(-0.12, 0.2, 0.05);
        leftFoot.castShadow = true;
        playerGroup.add(leftFoot);
        
        const rightFoot = new THREE.Mesh(footGeometry, shoeMaterial);
        rightFoot.position.set(0.12, 0.2, 0.05);
        rightFoot.castShadow = true;
        playerGroup.add(rightFoot);
        
        const numberGeometry = new THREE.PlaneGeometry(0.15, 0.15);
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 48px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('23', 32, 32);
        
        const numberTexture = new THREE.CanvasTexture(canvas);
        const numberMaterial = new THREE.MeshBasicMaterial({ map: numberTexture, transparent: true });
        
        const numberFront = new THREE.Mesh(numberGeometry, numberMaterial);
        numberFront.position.set(0, 1.4, 0.31);
        playerGroup.add(numberFront);
        
        this.player.mesh = playerGroup;
        this.player.position.set(0, 0, 5);
        this.player.mesh.position.copy(this.player.position);
        this.scene.add(this.player.mesh);
    }
    
    createBall() {
        const ballGeometry = new THREE.SphereGeometry(BALL_RADIUS, 32, 32);
        
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 256;
        const ctx = canvas.getContext('2d');
        
        const gradient = ctx.createRadialGradient(200, 100, 20, 256, 128, 200);
        gradient.addColorStop(0, '#ff8c42');
        gradient.addColorStop(0.5, '#e65c00');
        gradient.addColorStop(1, '#cc4400');
        
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, 512, 256);
        
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 4;
        
        ctx.beginPath();
        ctx.moveTo(256, 0);
        ctx.lineTo(256, 256);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(0, 128);
        ctx.bezierCurveTo(100, 50, 412, 50, 512, 128);
        ctx.stroke();
        
        ctx.beginPath();
        ctx.moveTo(0, 128);
        ctx.bezierCurveTo(100, 206, 412, 206, 512, 128);
        ctx.stroke();
        
        const ballTexture = new THREE.CanvasTexture(canvas);
        
        const ballMaterial = new THREE.MeshPhysicalMaterial({
            map: ballTexture,
            roughness: 0.6,
            metalness: 0.1,
            clearcoat: 0.3,
            clearcoatRoughness: 0.2
        });
        
        this.ball.mesh = new THREE.Mesh(ballGeometry, ballMaterial);
        this.ball.mesh.castShadow = true;
        this.ball.mesh.receiveShadow = true;
        
        this.ball.position.set(0.4, BALL_RADIUS + 0.5, 5.2);
        this.ball.mesh.position.copy(this.ball.position);
        this.scene.add(this.ball.mesh);
    }
    
    createEnvironment() {
        const skyGeometry = new THREE.SphereGeometry(400, 32, 32);
        const skyMaterial = new THREE.MeshBasicMaterial({
            color: 0x87CEEB,
            side: THREE.BackSide
        });
        const sky = new THREE.Mesh(skyGeometry, skyMaterial);
        this.scene.add(sky);
        
        const sunGeometry = new THREE.SphereGeometry(20, 32, 32);
        const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffff00 });
        const sun = new THREE.Mesh(sunGeometry, sunMaterial);
        sun.position.set(100, 150, -100);
        this.scene.add(sun);
        
        this.createStadium();
    }
    
    createStadium() {
        const standMaterial = new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.9 });
        
        for (let side = 0; side < 4; side++) {
            const isWidth = side % 2 === 0;
            const length = isWidth ? COURT_WIDTH + 20 : COURT_LENGTH + 20;
            const width = 8;
            
            const standGeometry = new THREE.BoxGeometry(isWidth ? length : width, 5, isWidth ? width : length);
            
            const stand = new THREE.Mesh(standGeometry, standMaterial);
            
            const angle = side * Math.PI / 2;
            const dist = isWidth ? COURT_LENGTH/2 + 8 : COURT_WIDTH/2 + 8;
            
            stand.position.x = Math.sin(angle) * dist;
            stand.position.z = Math.cos(angle) * dist;
            stand.position.y = 2.5;
            
            this.scene.add(stand);
        }
    }
    
    setupEventListeners() {
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        document.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        document.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        document.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        
        window.addEventListener('resize', () => this.onWindowResize());
        
        document.getElementById('startBtn').addEventListener('click', () => {
            this.startGame();
        });
    }
    
    handleKeyDown(e) {
        if (this.state !== GameState.PLAYING && this.state !== GameState.SHOOTING) return;
        
        switch(e.key.toLowerCase()) {
            case 'w':
                this.input.forward = true;
                break;
            case 's':
                this.input.backward = true;
                break;
            case 'a':
                this.input.left = true;
                break;
            case 'd':
                this.input.right = true;
                break;
            case ' ':
                e.preventDefault();
                if (!this.input.space) {
                    this.input.space = true;
                    this.dribble();
                }
                break;
            case 'q':
                this.input.q = true;
                this.tryDunk();
                break;
        }
    }
    
    handleKeyUp(e) {
        switch(e.key.toLowerCase()) {
            case 'w':
                this.input.forward = false;
                break;
            case 's':
                this.input.backward = false;
                break;
            case 'a':
                this.input.left = false;
                break;
            case 'd':
                this.input.right = false;
                break;
            case ' ':
                this.input.space = false;
                break;
            case 'q':
                this.input.q = false;
                break;
        }
    }
    
    handleMouseDown(e) {
        if (this.state !== GameState.PLAYING) return;
        if (e.button !== 0) return;
        
        this.state = GameState.SHOOTING;
        this.shooting.isAiming = true;
        this.shooting.power = 0;
        
        document.getElementById('powerBarContainer').style.display = 'block';
        document.getElementById('crosshair').style.display = 'block';
        
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }
    
    handleMouseUp(e) {
        if (!this.shooting.isAiming || e.button !== 0) return;
        
        this.shoot();
        
        this.shooting.isAiming = false;
        document.getElementById('powerBarContainer').style.display = 'none';
        document.getElementById('crosshair').style.display = 'none';
    }
    
    handleMouseMove(e) {
        if (this.shooting.isAiming) {
            const centerX = window.innerWidth / 2;
            const centerY = window.innerHeight / 2;
            
            this.shooting.mouseX = (e.clientX - centerX) / centerX;
            this.shooting.mouseY = (e.clientY - centerY) / centerY;
            
            const crosshair = document.getElementById('crosshair');
            crosshair.style.left = (e.clientX - 15) + 'px';
            crosshair.style.top = (e.clientY - 15) + 'px';
        }
    }
    
    onWindowResize() {
        this.camera.aspect = window.innerWidth / window.innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
    
    startGame() {
        document.getElementById('startScreen').style.display = 'none';
        this.state = GameState.PLAYING;
        
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }
    }
    
    dribble() {
        if (!this.player.hasBall) return;
        if (this.ball.isInAir) return;
        
        this.ball.velocity.y = 6;
        this.ball.isDribbling = true;
        this.playSound(200, 0.1, 'square');
    }
    
    tryDunk() {
        if (this.state !== GameState.PLAYING) return;
        if (!this.player.hasBall) return;
        
        const distanceToHoop = this.player.position.distanceTo(
            new THREE.Vector3(0, 0, -COURT_LENGTH/2)
        );
        
        if (distanceToHoop < 3) {
            this.performDunk();
        }
    }
    
    performDunk() {
        this.state = GameState.DUNKING;
        this.player.hasBall = false;
        
        const direction = new THREE.Vector3(
            0 - this.player.position.x,
            0,
            -COURT_LENGTH/2 - this.player.position.z
        ).normalize();
        
        this.ball.velocity.set(
            direction.x * 15,
            12,
            direction.z * 15
        );
        this.ball.isInAir = true;
        
        this.playSound(300, 0.2, 'sine');
        
        setTimeout(() => {
            this.playSound(400, 0.3, 'sine');
            this.addScore(2);
            this.showMessage('扣篮!');
        }, 500);
        
        setTimeout(() => {
            this.state = GameState.PLAYING;
        }, 2000);
    }
    
    shoot() {
        if (!this.player.hasBall) return;
        
        this.player.hasBall = false;
        this.state = GameState.PLAYING;
        
        const power = this.shooting.power / 100;
        const shootPower = 10 + power * 15;
        
        const direction = new THREE.Vector3();
        direction.x = this.shooting.mouseX * 0.5;
        direction.y = 0.5 + this.shooting.mouseY * -0.3 + power * 0.3;
        direction.z = -1 - power * 0.5;
        
        const forward = new THREE.Vector3(
            Math.sin(this.player.rotation),
            0,
            Math.cos(this.player.rotation)
        );
        
        const shootDirection = new THREE.Vector3();
        shootDirection.x = direction.x + forward.x * 0.5;
        shootDirection.y = direction.y;
        shootDirection.z = direction.z + forward.z * 0.5;
        shootDirection.normalize();
        
        this.ball.velocity.copy(shootDirection.multiplyScalar(shootPower));
        this.ball.isInAir = true;
        this.ball.isDribbling = false;
        
        this.playSound(250, 0.15, 'sine');
    }
    
    addScore(points) {
        this.score += points;
        document.getElementById('score').textContent = '得分: ' + this.score;
        
        for (let i = 0; i < 20; i++) {
            this.createParticle(
                new THREE.Vector3(0, HOOP_HEIGHT, -COURT_LENGTH/2),
                0xffff00
            );
        }
    }
    
    showMessage(text) {
        const message = document.getElementById('message');
        message.textContent = text;
        message.style.opacity = '1';
        
        setTimeout(() => {
            message.style.opacity = '0';
        }, 1500);
    }
    
    createParticle(position, color) {
        const geometry = new THREE.SphereGeometry(0.05, 4, 4);
        const material = new THREE.MeshBasicMaterial({ color });
        const particle = new THREE.Mesh(geometry, material);
        
        particle.position.copy(position);
        particle.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 10,
            Math.random() * 10,
            (Math.random() - 0.5) * 10
        );
        particle.life = 1.0;
        
        this.particles.push(particle);
        this.scene.add(particle);
    }
    
    updatePlayer(deltaTime) {
        if (this.state === GameState.MENU || this.state === GameState.DUNKING) return;
        
        const moveDirection = new THREE.Vector3();
        
        if (this.input.forward) moveDirection.z -= 1;
        if (this.input.backward) moveDirection.z += 1;
        if (this.input.left) moveDirection.x -= 1;
        if (this.input.right) moveDirection.x += 1;
        
        if (moveDirection.length() > 0) {
            moveDirection.normalize();
            
            const targetRotation = Math.atan2(moveDirection.x, moveDirection.z);
            this.player.rotation = targetRotation;
            
            const speed = this.player.speed * deltaTime;
            this.player.position.x += moveDirection.x * speed;
            this.player.position.z += moveDirection.z * speed;
            
            const halfWidth = COURT_WIDTH / 2 - PLAYER_RADIUS;
            const halfLength = COURT_LENGTH / 2 - PLAYER_RADIUS;
            
            this.player.position.x = Math.max(-halfWidth, Math.min(halfWidth, this.player.position.x));
            this.player.position.z = Math.max(-halfLength, Math.min(halfLength, this.player.position.z));
        }
        
        this.player.mesh.position.copy(this.player.position);
        this.player.mesh.rotation.y = this.player.rotation;
    }
    
    updateBall(deltaTime) {
        if (this.state === GameState.MENU) return;
        
        if (this.player.hasBall && !this.shooting.isAiming) {
            const forward = new THREE.Vector3(
                Math.sin(this.player.rotation),
                0,
                Math.cos(this.player.rotation)
            );
            
            const targetPos = this.player.position.clone();
            targetPos.x += forward.x * 0.4;
            targetPos.y += 1.5 + this.player.dribbleHeight;
            targetPos.z += forward.z * 0.4;
            
            this.ball.position.lerp(targetPos, deltaTime * 15);
            this.ball.mesh.position.copy(this.ball.position);
            
            this.player.dribbleTimer += deltaTime;
            this.player.dribbleHeight = Math.sin(this.player.dribbleTimer * 5) * 0.1;
            
            return;
        }
        
        if (this.shooting.isAiming) {
            const forward = new THREE.Vector3(
                Math.sin(this.player.rotation),
                0,
                Math.cos(this.player.rotation)
            );
            
            const targetPos = this.player.position.clone();
            targetPos.x += forward.x * 0.4;
            targetPos.y += 1.8;
            targetPos.z += forward.z * 0.4;
            
            this.ball.position.lerp(targetPos, deltaTime * 15);
            this.ball.mesh.position.copy(this.ball.position);
            return;
        }
        
        this.ball.velocity.y += GRAVITY * deltaTime;
        
        if (this.ball.isInAir) {
            this.ball.angularVelocity += deltaTime * 10;
            this.ball.mesh.rotation.x = this.ball.angularVelocity;
            this.ball.mesh.rotation.z = this.ball.angularVelocity * 0.5;
        }
        
        this.ball.position.x += this.ball.velocity.x * deltaTime;
        this.ball.position.y += this.ball.velocity.y * deltaTime;
        this.ball.position.z += this.ball.velocity.z * deltaTime;
        
        if (this.ball.position.y <= BALL_RADIUS) {
            this.ball.position.y = BALL_RADIUS;
            
            if (this.ball.velocity.y < -2) {
                this.ball.velocity.y = -this.ball.velocity.y * 0.7;
                this.playSound(150, 0.05, 'square');
                
                if (this.ball.velocity.length() < 3 && !this.player.hasBall) {
                    const distToPlayer = this.ball.position.distanceTo(this.player.position);
                    if (distToPlayer < 1.5) {
                        this.player.hasBall = true;
                        this.ball.isInAir = false;
                        this.ball.velocity.set(0, 0, 0);
                    }
                }
            } else {
                this.ball.velocity.y = 0;
                this.ball.isInAir = false;
            }
            
            this.ball.velocity.x *= 0.9;
            this.ball.velocity.z *= 0.9;
        }
        
        this.checkHoopCollision();
        this.checkBackboardCollision();
        
        this.ball.mesh.position.copy(this.ball.position);
    }
    
    checkHoopCollision() {
        const hoopCenter = new THREE.Vector3(0, HOOP_HEIGHT, -COURT_LENGTH/2);
        const ballToHoop = this.ball.position.clone().sub(hoopCenter);
        ballToHoop.y = 0;
        const horizontalDist = ballToHoop.length();
        
        if (horizontalDist < HOOP_RADIUS + BALL_RADIUS) {
            const verticalDiff = this.ball.position.y - HOOP_HEIGHT;
            
            if (verticalDiff > -BALL_RADIUS && verticalDiff < BALL_RADIUS) {
                if (horizontalDist > HOOP_RADIUS - BALL_RADIUS * 0.5) {
                    const normal = ballToHoop.normalize();
                    const dot = this.ball.velocity.dot(normal);
                    
                    if (dot < 0) {
                        this.ball.velocity.sub(normal.multiplyScalar(2 * dot));
                        this.ball.velocity.multiplyScalar(0.8);
                        this.playSound(200, 0.08, 'sine');
                    }
                }
            }
        }
        
        const scoreTriggerPos = this.hoop.scoreTrigger.position;
        
        if (this.ball.isInAir && 
            this.ball.position.y < scoreTriggerPos.y + 0.3 &&
            this.ball.position.y > scoreTriggerPos.y - 0.3) {
            
            const dist2D = Math.sqrt(
                Math.pow(this.ball.position.x - scoreTriggerPos.x, 2) +
                Math.pow(this.ball.position.z - scoreTriggerPos.z, 2)
            );
            
            if (dist2D < HOOP_RADIUS - 0.1) {
                if (this.ball.velocity.y < 0) {
                    this.addScore(2);
                    this.showMessage('得分!');
                    this.playSound(523, 0.1, 'sine');
                    
                    setTimeout(() => this.playSound(659, 0.1, 'sine'), 100);
                    setTimeout(() => this.playSound(784, 0.2, 'sine'), 200);
                    
                    this.ball.velocity.y *= 0.5;
                }
            }
        }
    }
    
    checkBackboardCollision() {
        const backboardX = 0;
        const backboardZ = -COURT_LENGTH/2 - 0.6;
        const backboardMinY = HOOP_HEIGHT - 0.4;
        const backboardMaxY = HOOP_HEIGHT + 0.85;
        const backboardMinX = -0.9;
        const backboardMaxX = 0.9;
        
        const ballPos = this.ball.position;
        const ballVel = this.ball.velocity;
        
        if (ballPos.x >= backboardMinX && ballPos.x <= backboardMaxX &&
            ballPos.y >= backboardMinY && ballPos.y <= backboardMaxY) {
            
            const distToBackboard = Math.abs(ballPos.z - backboardZ);
            
            if (distToBackboard < BALL_RADIUS + 0.03 && ballVel.z < 0) {
                ballVel.z = -ballVel.z * 0.6;
                ballPos.z = backboardZ + BALL_RADIUS + 0.04;
                this.playSound(180, 0.08, 'sine');
            }
        }
    }
    
    updateShooting(deltaTime) {
        if (!this.shooting.isAiming) return;
        
        this.shooting.power += this.shooting.powerIncrement * deltaTime;
        
        if (this.shooting.power > this.shooting.maxPower) {
            this.shooting.power = 0;
        }
        
        const powerBar = document.getElementById('powerBar');
        powerBar.style.width = this.shooting.power + '%';
    }
    
    updateCamera(deltaTime) {
        if (this.state === GameState.MENU) {
            this.camera.position.set(0, 8, 15);
            this.camera.lookAt(0, 2, 0);
            return;
        }
        
        const targetPos = this.player.position.clone();
        
        const cameraOffset = new THREE.Vector3(
            Math.sin(this.player.rotation) * -this.cameraSettings.distance,
            this.cameraSettings.height,
            Math.cos(this.player.rotation) * -this.cameraSettings.distance
        );
        
        const desiredCameraPos = targetPos.clone().add(cameraOffset);
        
        this.camera.position.lerp(desiredCameraPos, this.cameraSettings.smoothness);
        
        const lookAtPos = targetPos.clone();
        lookAtPos.y += 1;
        
        if (this.shooting.isAiming) {
            lookAtPos.x += this.shooting.mouseX * 2;
            lookAtPos.z -= 2;
        }
        
        this.camera.lookAt(lookAtPos);
    }
    
    updateParticles(deltaTime) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const particle = this.particles[i];
            
            particle.velocity.y += GRAVITY * deltaTime * 0.5;
            particle.position.add(particle.velocity.clone().multiplyScalar(deltaTime));
            particle.life -= deltaTime;
            
            particle.scale.setScalar(particle.life);
            
            if (particle.life <= 0) {
                this.scene.remove(particle);
                this.particles.splice(i, 1);
            }
        }
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        const deltaTime = Math.min(this.clock.getDelta(), 0.1);
        
        this.updatePlayer(deltaTime);
        this.updateBall(deltaTime);
        this.updateShooting(deltaTime);
        this.updateCamera(deltaTime);
        this.updateParticles(deltaTime);
        
        this.renderer.render(this.scene, this.camera);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    new BasketballGame();
});
