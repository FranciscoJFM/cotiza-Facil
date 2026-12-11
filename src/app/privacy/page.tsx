import type { Metadata } from 'next';
import Link from 'next/link';
import styles from './privacy.module.css';

export const metadata: Metadata = {
    title: 'Política de privacidad | Cotiza Fácil',
    description: 'Información sobre el almacenamiento local y el uso de datos en Cotiza Fácil.',
};

export default function PrivacyPage() {
    return (
        <main className={styles.page}>
            <Link className={styles.backLink} href="/">← Volver a Cotiza Fácil</Link>
            <article className={styles.policy}>
                <p className={styles.eyebrow}>COTIZA FÁCIL</p>
                <h1>Política de privacidad</h1>
                <p className={styles.updated}>Última actualización: 10 de diciembre de 2026</p>

                <p>
                    Esta política explica cómo Cotiza Fácil trata la información cuando utilizas la aplicación
                    para administrar clientes y crear cotizaciones.
                </p>

                <h2>Información que guardas en la aplicación</h2>
                <p>
                    Los nombres y datos de contacto de clientes, los conceptos y precios de cotizaciones y los
                    datos del negocio que ingresas se guardan en el almacenamiento local del navegador de este
                    dispositivo. Cotiza Fácil no crea una cuenta, no sincroniza esa información con un servidor
                    y no incorpora publicidad ni analítica dentro de la aplicación.
                </p>
                <p>
                    El almacenamiento local no está cifrado por Cotiza Fácil. Otras personas con acceso a tu
                    dispositivo o perfil de navegador podrían ver esa información. Descargar un respaldo crea
                    un archivo JSON en el dispositivo; ese archivo no se elimina al borrar los datos de la app.
                </p>

                <h2>Uso compartido con otros servicios</h2>
                <p>
                    Si eliges compartir una cotización por WhatsApp, el teléfono del cliente y el texto preparado
                    para el mensaje se envían a WhatsApp, sujeto a sus términos y política de privacidad.
                    La impresión o creación de PDF se realiza mediante las funciones del navegador y del sistema.
                    No compartimos datos con esos servicios hasta que eliges usar esas funciones.
                </p>
                <p>
                    El proveedor de alojamiento y la infraestructura de internet pueden procesar datos técnicos
                    de conexión necesarios para entregar el sitio, como la dirección IP, el navegador y la hora
                    de acceso. Cotiza Fácil no usa esos datos para crear perfiles de usuarios.
                </p>

                <h2>Conservación y eliminación</h2>
                <p>
                    Los registros permanecen en el almacenamiento de este navegador hasta que los elimines.
                    En Perfil puedes borrar todas las cotizaciones, clientes y datos del negocio guardados en
                    el dispositivo. También puedes borrar los datos del sitio desde la configuración del
                    navegador. Los archivos de respaldo descargados deben eliminarse por separado.
                </p>
                <p>
                    Restaurar un respaldo reemplaza la información local existente por los datos incluidos en
                    ese archivo. Revisa el archivo antes de restaurarlo y conserva copias de seguridad en un
                    lugar seguro.
                </p>

                <h2>Privacidad de menores</h2>
                <p>
                    Cotiza Fácil es una herramienta para administrar un negocio y no está diseñada para que la
                    utilicen niños.
                </p>

                <h2>Cambios y contacto</h2>
                <p>
                    Esta política puede actualizarse cuando cambien las funciones o el tratamiento de datos.
                    Para consultas sobre privacidad, escribe a{' '}
                    <a href="mailto:appsuper2026@gmail.com">appsuper2026@gmail.com</a>.
                </p>
            </article>
        </main>
    );
}
