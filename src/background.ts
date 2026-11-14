import PushbulletApiPusher from "./libs/PushbulletApiPusher"

let popupPort: chrome.runtime.Port | null = null;

chrome.runtime.onConnect.addListener((port) => {
    if (port.name === "popup-channel") {
        popupPort = port;
        console.log("El popup se ha abierto");

        // Detectar exactamente cuándo se cierra el popup
        port.onDisconnect.addListener(() => {
            popupPort = null;
            console.log("El popup se ha cerrado");
        });
    }
});

chrome.runtime.onInstalled.addListener(async () => {
    const data = await chrome.storage.local.get('access_token')
    const accessToken = data['access_token'] as string
    if (!accessToken) return
    listenUpdates({
        accessToken,
        async onMessage(m) {
            const data = JSON.parse(m.data)
            if (data.subtype !== "push" || popupPort != null) {
                return
            }
            const milisegundosHaceDosMinutos = Date.now() - (15 * 1000);
            const timestamp = Math.floor(milisegundosHaceDosMinutos / 1000);
            const dataPushes = await PushbulletApiPusher.getInstance({ token: accessToken })
                .getPushes('', timestamp)
            console.log(dataPushes)
            const pushEmitted = dataPushes.pushes[0]
            var notificationId = 'pushbullet_notification_' + Date.now()
            chrome.notifications.create(notificationId, {
                type: 'basic',
                iconUrl: 'icons/icon128.png',
                title: 'Pushbullet by sarman',
                message: pushEmitted.type == 'file' ? 'Nuevo archivo' : pushEmitted.body,
                priority: 2
            });
            chrome.notifications.onClicked.addListener((clickedId) => {
                if (clickedId === notificationId) {
                    chrome.tabs.create({
                        url: pushEmitted.type == 'link' ? pushEmitted.body : chrome.runtime.getURL('index.html#/')
                    })
                }
            });
        }
    })
    console.log('Extensión Pushbullet instalada o actualizada correctamente.');
});

function listenUpdates({ onMessage, accessToken }: {
    accessToken: string
    onMessage: (message: any) => void
}) {

    const wsUrl = `wss://stream.pushbullet.com/websocket/${accessToken}`;

    // Crear la conexión WebSocket nativa
    const socket = new WebSocket(wsUrl);

    // Evento: Conexión abierta con éxito
    socket.addEventListener("open", () => {
        console.log("Conectado a Pushbullet WebSocket correctamente.");
        console.log('Escuchando actualizaciones')
    });

    // Evento: Mensaje recibido desde Pushbullet
    socket.addEventListener("message", (event) => {
        try {
            console.log(event.type, JSON.stringify(event))
            onMessage(event)
        } catch (error) {
            console.error("Error al parsear el mensaje JSON:", error);
        }
    });

    // Evento: Error en la conexión
    socket.addEventListener("error", (event) => {
        console.error("Error en el WebSocket:", event);
    });

    // Evento: Conexión cerrada
    socket.addEventListener("close", (event) => {
        console.log(`Conexión cerrada. Código: ${event.code}, Razón: ${event.reason}`);
    });
    return {
        close() {
            socket.close()
        }
    }
}