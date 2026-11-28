import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ColorPickerModal, { PALETTE_COLORS } from '../components/ColorPickerModal';
import ConnectingJourneyButton from '../components/ConnectingJourneyButton';
import CountdownTimer from '../components/CountdownTimer';
import DoYouKnowSection from '../components/DoYouKnowSection';
import Header from '../components/Header';
import NoticeFooter from '../components/NoticeFooter';
import QRCodeSection from '../components/QRCodeSection';
import TicketCard from '../components/TicketCard';

const BOOKING_CUSTOMIZATION_STORAGE_KEY = '@uts/booking-customization';
const DEFAULT_TICKET_DETAILS = {
  accentColor: '#F39C12',
  referenceNumber: '18007',
  source: 'PANVEL',
  destination: 'THANE',
  via: 'SNCR-TUH',
  distance: '37',
  trainType: 'AC-EMU',
  fare: '210.00',
};

function getNonEmptyString(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function normalizeBookingHour(value, fallback) {
  if (typeof value !== 'string' || !/^\d{1,2}$/.test(value)) {
    return fallback;
  }

  const hour = Number(value);
  return hour >= 0 && hour <= 23 ? String(hour).padStart(2, '0') : fallback;
}

function restoreEmptyTicketDetails(details, defaultBookingHour) {
  return {
    ...details,
    referenceNumber: getNonEmptyString(details.referenceNumber, DEFAULT_TICKET_DETAILS.referenceNumber),
    source: getNonEmptyString(details.source, DEFAULT_TICKET_DETAILS.source),
    destination: getNonEmptyString(details.destination, DEFAULT_TICKET_DETAILS.destination),
    via: getNonEmptyString(details.via, DEFAULT_TICKET_DETAILS.via),
    distance: getNonEmptyString(details.distance, DEFAULT_TICKET_DETAILS.distance),
    fare: getNonEmptyString(details.fare, DEFAULT_TICKET_DETAILS.fare),
    bookingHour: normalizeBookingHour(details.bookingHour, defaultBookingHour),
  };
}

function getStoredTicketDetails(storedValue, defaultBookingHour) {
  if (!storedValue) {
    return { ...DEFAULT_TICKET_DETAILS, bookingHour: defaultBookingHour };
  }

  const parsedValue = JSON.parse(storedValue);
  if (!parsedValue || typeof parsedValue !== 'object' || Array.isArray(parsedValue)) {
    throw new Error('Stored booking customization must be an object.');
  }

  const savedDistance = typeof parsedValue.distance === 'string'
    ? parsedValue.distance.match(/\d+(?:\.\d+)?/)?.[0]
    : undefined;

  return {
    accentColor: PALETTE_COLORS.includes(parsedValue.accentColor)
      ? parsedValue.accentColor
      : DEFAULT_TICKET_DETAILS.accentColor,
    referenceNumber: getNonEmptyString(
      typeof parsedValue.referenceNumber === 'string'
        ? parsedValue.referenceNumber.replace(/\D/g, '')
        : '',
      DEFAULT_TICKET_DETAILS.referenceNumber
    ),
    source: getNonEmptyString(parsedValue.source, DEFAULT_TICKET_DETAILS.source),
    destination: getNonEmptyString(parsedValue.destination, DEFAULT_TICKET_DETAILS.destination),
    via: getNonEmptyString(parsedValue.via, DEFAULT_TICKET_DETAILS.via),
    distance: savedDistance || DEFAULT_TICKET_DETAILS.distance,
    trainType: ['AC-EMU', 'ORDINARY'].includes(parsedValue.trainType)
      ? parsedValue.trainType
      : DEFAULT_TICKET_DETAILS.trainType,
    fare: getNonEmptyString(parsedValue.fare, DEFAULT_TICKET_DETAILS.fare),
    bookingHour: normalizeBookingHour(parsedValue.bookingHour, defaultBookingHour),
  };
}

function getFormattedBookingDate() {
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // Current time minus 52 minutes
  const bookingTime = new Date(Date.now() - 52 * 60 * 1000);

  const day = bookingTime.getDate();
  const month = MONTHS[bookingTime.getMonth()];
  const year = bookingTime.getFullYear();
  const hours = String(bookingTime.getHours()).padStart(2, '0');
  const minutes = String(bookingTime.getMinutes()).padStart(2, '0');

  return {
    date: `${day} ${month} ${year}, `,
    hour: hours,
    minute: minutes,
  };
}

function getFormattedValidityText() {
  // Tomorrow's date
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  const day = String(tomorrow.getDate()).padStart(2, '0');
  const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
  const year = tomorrow.getFullYear();

  return `Valid for one ret. jrny. till midnight of ${day}/${month}/${year}`;
}

export default function BookingDetailsScreen({ navigation }) {
  const bookingDate = useMemo(() => getFormattedBookingDate(), []);
  const [ticketDetails, setTicketDetails] = useState({
    ...DEFAULT_TICKET_DETAILS,
    bookingHour: bookingDate.hour,
  });
  const [isCustomizationLoaded, setIsCustomizationLoaded] = useState(false);
  const [isEditingEnabled, setIsEditingEnabled] = useState(false);
  const [editedFields, setEditedFields] = useState({});
  const [isColorPickerVisible, setIsColorPickerVisible] = useState(false);
  const [storageError, setStorageError] = useState('');
  const writeQueueRef = useRef(Promise.resolve());

  const validityText = useMemo(() => getFormattedValidityText(), []);

  useEffect(() => {
    let isMounted = true;

    AsyncStorage.getItem(BOOKING_CUSTOMIZATION_STORAGE_KEY)
      .then((storedValue) => {
        const loadedDetails = getStoredTicketDetails(storedValue, bookingDate.hour);
        if (isMounted) {
          setTicketDetails(loadedDetails);
          setStorageError('');
          setIsCustomizationLoaded(true);
        }
      })
      .catch((error) => {
        console.error('Failed to load booking customization.', error);
        if (isMounted) {
          setStorageError('Saved ticket details could not be loaded. Editing is unavailable to protect your saved data.');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [bookingDate.hour]);

  useEffect(() => {
    if (!isCustomizationLoaded) {
      return;
    }

    writeQueueRef.current = writeQueueRef.current
      .then(() =>
        AsyncStorage.setItem(BOOKING_CUSTOMIZATION_STORAGE_KEY, JSON.stringify(ticketDetails))
      )
      .then(() => setStorageError(''))
      .catch((error) => {
        console.error('Failed to save booking customization.', error);
        setStorageError('Your latest edits could not be saved. Please try again.');
      });
  }, [ticketDetails, isCustomizationLoaded]);

  const updateTicketDetail = (field, value) => {
    setTicketDetails((details) => ({ ...details, [field]: value }));
    setEditedFields((fields) => ({ ...fields, [field]: true }));
  };

  const swapStations = () => {
    setTicketDetails((details) => ({
      ...details,
      source: details.destination,
      destination: details.source,
    }));
    setEditedFields((fields) => ({ ...fields, source: true, destination: true }));
  };

  const toggleEditing = () => {
    if (isEditingEnabled) {
      setTicketDetails((details) => restoreEmptyTicketDetails(details, bookingDate.hour));
      setIsEditingEnabled(false);
      setIsColorPickerVisible(false);
      return;
    }

    setEditedFields({});
    setIsEditingEnabled(true);
  };

  const canEdit = isCustomizationLoaded && isEditingEnabled;
  const highlightedFields = canEdit
    ? {
        source: !editedFields.source,
        destination: !editedFields.destination,
        via: !editedFields.via,
        distance: !editedFields.distance,
        trainType: !editedFields.trainType,
        fare: !editedFields.fare,
      }
    : {};
  const highlightReference = canEdit && !editedFields.referenceNumber;
  const highlightAccentColor = canEdit && !editedFields.accentColor;
  const highlightBookingHour = canEdit && !editedFields.bookingHour;

  const ticketInfo = {
    journeyCode: 'XHNEH914B',
    source: ticketDetails.source,
    destination: ticketDetails.destination,
    via: ticketDetails.via,
    distance: ticketDetails.distance,
    passengers: '1 Adult, 0 Child',
    ticketType: 'RETURN',
    trainType: ticketDetails.trainType,
    classType: 'FIRST',
    fare: ticketDetails.fare,
    barcodeString: 'IR:27AAAGM0289C2ZI',
    validityText,
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        mobileNumber="8451973961"
        onBackPress={() => navigation?.goBack()}
      />

      {storageError ? <Text style={styles.storageError}>{storageError}</Text> : null}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        <View>
          {/* Greeting Banner */}
          <View style={styles.greetingBanner}>
            <Text style={styles.greetingText}>Thank You ANWIT, Happy Journey!</Text>
          </View>

          {/* Countdown Timer Section */}
          <CountdownTimer
            timer="04:59"
            bookingDate={bookingDate.date}
            bookingHour={ticketDetails.bookingHour}
            bookingMinute={bookingDate.minute}
            onBookingHourChange={(value) =>
              updateTicketDetail('bookingHour', value.replace(/\D/g, '').slice(0, 2))
            }
            highlightBookingHour={highlightBookingHour}
            referenceNumber={ticketDetails.referenceNumber}
            onReferenceNumberChange={(value) => updateTicketDetail('referenceNumber', value)}
            editable={canEdit}
            highlightReference={highlightReference}
            highlightAccentColor={highlightAccentColor}
            accentColor={ticketDetails.accentColor}
            onColorPress={canEdit ? () => setIsColorPickerVisible(true) : undefined}
          />

          {/* Main Ticket Details Card */}
          <TicketCard
            ticketData={ticketInfo}
            onChangeField={updateTicketDetail}
            onSwapStations={swapStations}
            editable={canEdit}
            highlightedFields={highlightedFields}
            highlightAccentColor={highlightAccentColor}
            accentColor={ticketDetails.accentColor}
            onColorPress={canEdit ? () => setIsColorPickerVisible(true) : undefined}
          />

          {/* Important Notice Footer */}
          <NoticeFooter />
        </View>

        {/* Connecting Journey Notice & Button */}
        <View style={styles.connectingJourneyContainer}>
          <Text style={styles.connectingNoticeText}>
            Connecting Journey: Validity till 1 hrs...
          </Text>
          <ConnectingJourneyButton onPress={() => console.log('Connecting Journey Clicked')} />
        </View>

        {/* QR Code Section */}
        <QRCodeSection
          onPress={toggleEditing}
          editingEnabled={isEditingEnabled}
          disabled={!isCustomizationLoaded}
        />

        {/* Do You Know Section */}
        <DoYouKnowSection />
      </ScrollView>

      {/* Instant Color Picker Modal */}
      <ColorPickerModal
        visible={isColorPickerVisible}
        selectedColor={ticketDetails.accentColor}
        onSelectColor={(color) => updateTicketDetail('accentColor', color)}
        onClose={() => setIsColorPickerVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b65beff',
  },
  scrollView: {
    flex: 1,
    backgroundColor: '#F1F2F4',
  },
  scrollContainer: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: '#F1F2F4',
    flexGrow: 1,
  },
  greetingBanner: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: -16,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 15,
  },
  greetingText: {
    fontSize: 15,
    fontWeight: '400',
    color: '#333333',
  },
  storageError: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    color: '#991B1B',
    backgroundColor: '#FEE2E2',
    fontSize: 12,
  },
  connectingJourneyContainer: {
    marginVertical: 4,
  },
  connectingNoticeText: {
    fontSize: 12,
    color: '#666666',
    textAlign: 'center',
    marginBottom: 4,
  },
});
